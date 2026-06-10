import { parseTicket } from "./parse";
import { preprocess, type PreprocessMode } from "./preprocess";
import type { ParsedTicket } from "./types";

export type ScanProgress = (fraction: number, label: string) => void;

const VARIANTS: PreprocessMode[] = ["adaptive", "binary", "gray"];

/** Count of the three required fields that parsed (date depends on kind). */
export function fieldScore(p: ParsedTicket): number {
  const date = p.kind === "validation" ? p.validationDate : p.drawDate;
  return (p.ticketNumber ? 1 : 0) + (p.agentNumber ? 1 : 0) + (date ? 1 : 0);
}

/** Most frequent non-empty value; ties go to the earliest (highest-priority) variant. */
function vote(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** Combine per-variant parses into one result by voting on each field. */
export function combineParses(parses: ParsedTicket[]): ParsedTicket {
  // "PAY" is a definitive validation marker, so one variant seeing it is enough
  // (a ticket never has it). The date is voted neutrally, then routed by kind.
  const validation = parses.some((p) => p.kind === "validation");
  const kind: ParsedTicket["kind"] = validation ? "validation" : "ticket";
  const ticketNumber = vote(parses.map((p) => p.ticketNumber));
  const agentNumber = vote(parses.map((p) => p.agentNumber));
  const date = vote(parses.map((p) => p.drawDate || p.validationDate));
  const amount = vote(parses.map((p) => p.amount));

  const drawDate = validation ? "" : date;
  const validationDate = validation ? date : "";
  const valid = Boolean(ticketNumber && agentNumber && date);
  const missing = [
    !ticketNumber && "ticket number",
    !date && (validation ? "validation date" : "draw date"),
    !agentNumber && "agent number",
  ].filter((x): x is string => Boolean(x));

  return {
    kind,
    valid,
    ticketNumber,
    drawDate,
    agentNumber,
    validationDate,
    amount,
    reason: valid ? "" : `couldn't read ${missing.join(", ")}`,
    raw: parses.map((p) => p.raw).join("\n--- variant ---\n"),
  };
}

type RecognizeFn = (canvas: HTMLCanvasElement) => Promise<string>;

/** OCR all three enhanced variants at one orientation and vote. */
async function scanOrientation(
  recognize: RecognizeFn,
  file: File,
  deg: number,
): Promise<ParsedTicket> {
  const parses: ParsedTicket[] = [];
  for (const mode of VARIANTS) {
    const canvas = await preprocess(file, mode, deg);
    parses.push(parseTicket(await recognize(canvas)));
  }
  return combineParses(parses);
}

/**
 * OCR a ticket/validation photo. Scans upright first (3 enhanced variants, voted
 * per field); if that doesn't yield a valid read, retries at 90/270/180° to
 * cope with sideways photos. Returns the first valid result, else the best
 * partial one. A single Tesseract worker is reused for every pass.
 *
 * Loaded lazily so Tesseract (and its worker/wasm) never touches the server
 * bundle and only downloads when the user actually scans.
 */
export async function scanTicket(
  file: File,
  onProgress?: ScanProgress,
): Promise<ParsedTicket> {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") {
        onProgress?.(m.progress, "Reading ticket");
      } else {
        onProgress?.(0, "Preparing OCR engine");
      }
    },
  });
  const recognize: RecognizeFn = async (canvas) =>
    (await worker.recognize(canvas)).data.text;

  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    // Upright first. If it's valid, or even partially read (≥2 fields), the photo
    // is oriented correctly — return it rather than risk rotating into garbage.
    const upright = await scanOrientation(recognize, file, 0);
    if (upright.valid || fieldScore(upright) >= 2) return upright;

    // Upright read almost nothing — the photo may be sideways. Try rotations.
    let best = upright;
    for (const deg of [90, 270, 180]) {
      onProgress?.(0, "Trying a rotated angle");
      const result = await scanOrientation(recognize, file, deg);
      if (result.valid) return result;
      if (fieldScore(result) > fieldScore(best)) best = result;
    }
    return best;
  } finally {
    await worker.terminate();
  }
}
