/**
 * OCR test harness — runs the real preprocessing + Tesseract + parser on every
 * image in ./ticket-sample, mirroring the browser's scanTicket (orientation
 * trial + 3-variant voting via the shared combineParses).
 *
 *   npm run ocr                 # all images
 *   npm run ocr -- 658 4D --raw # filter by name, dump raw OCR text
 */
import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { enhance, type PreprocessMode } from "../src/lib/preprocess";
import { parseTicket } from "../src/lib/parse";
import { combineParses, fieldScore } from "../src/lib/ocr";

const DIR = path.join(process.cwd(), "ticket-sample");

function buildCanvasBuffer(img: Image, mode: PreprocessMode, deg: number): Buffer {
  const baseW = img.width;
  const baseH = img.height;
  const targetW = Math.min(2200, Math.max(1500, baseW));
  const scale = targetW / baseW;
  const dw = Math.round(baseW * scale);
  const dh = Math.round(baseH * scale);
  const rot = ((deg % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const cw = swap ? dh : dw;
  const ch = swap ? dw : dh;

  const canvas = createCanvas(cw, ch);
  const ctx = canvas.getContext("2d");
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const image = ctx.getImageData(0, 0, cw, ch);
  enhance(image.data as unknown as Uint8ClampedArray, cw, ch, mode);
  ctx.putImageData(image, 0, 0);
  return canvas.toBuffer("image/png");
}

async function recognize(worker: Worker, buf: Buffer): Promise<string> {
  const { data } = await worker.recognize(buf);
  return data.text;
}

async function scanOrientation(worker: Worker, img: Image, deg: number) {
  const parses = [];
  for (const mode of ["adaptive", "binary", "gray"] as PreprocessMode[]) {
    parses.push(parseTicket(await recognize(worker, buildCanvasBuffer(img, mode, deg))));
  }
  return { combined: combineParses(parses), raw: parses.map((p) => p.raw).join("\n") };
}

// Mirrors src/lib/ocr.ts scanTicket: upright first; rotate only if upright is blank.
async function scan(worker: Worker, img: Image) {
  const upright = await scanOrientation(worker, img, 0);
  if (upright.combined.valid || fieldScore(upright.combined) >= 2) {
    return { deg: 0, ...upright };
  }
  let best = { deg: 0, ...upright };
  for (const deg of [90, 270, 180]) {
    const r = await scanOrientation(worker, img, deg);
    if (r.combined.valid) return { deg, ...r };
    if (fieldScore(r.combined) > fieldScore(best.combined)) best = { deg, ...r };
  }
  return best;
}

(async () => {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const showRaw = process.argv.includes("--raw");
  const allFiles = fs.readdirSync(DIR).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
  const files = args.length
    ? allFiles.filter((f) => args.some((a) => f.toLowerCase().includes(a.toLowerCase())))
    : allFiles;

  const worker = await createWorker("eng", 1, { logger: () => {} });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });

  let failures = 0;
  for (const f of files) {
    const img = await loadImage(path.join(DIR, f));
    const { deg, combined: c, raw } = await scan(worker, img);
    if (!c.valid) failures++;
    const date = c.kind === "validation" ? c.validationDate : c.drawDate;
    console.log(
      `${c.valid ? "OK  " : "FAIL"} | ${f.padEnd(44)} | rot=${String(deg).padStart(3)} | ${c.kind.padEnd(10)} | ` +
        `T:${(c.ticketNumber || "-").padEnd(19)} ${c.kind === "validation" ? "V" : "D"}:${(date || "-").padEnd(10)} A:${(c.agentNumber || "-").padEnd(10)} ${c.amount ? "$" + c.amount : ""}`,
    );
    if (!c.valid || showRaw) {
      console.log(raw.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => "   | " + l).join("\n"));
      console.log("   " + "-".repeat(60));
    }
  }
  await worker.terminate();
  console.log(`\n${files.length - failures}/${files.length} valid, ${failures} failed`);
})();
