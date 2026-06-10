import { parseTicket } from "./parse";
import { preprocess, type PreprocessMode } from "./preprocess";
import type { ParsedTicket } from "./types";

export type ScanProgress = (fraction: number, label: string) => void;

// Diverse views of the same photo. Order matters: ties in voting fall to the
// earliest (most reliable) variant.
const VARIANTS: PreprocessMode[] = ["adaptive", "binary", "gray"];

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
function combine(parses: ParsedTicket[]): ParsedTicket {
  const ticketNumber = vote(parses.map((p) => p.ticketNumber));
  const drawDate = vote(parses.map((p) => p.drawDate));
  const agentNumber = vote(parses.map((p) => p.agentNumber));
  const valid = Boolean(ticketNumber && agentNumber && drawDate);
  const missing = [
    !ticketNumber && "ticket number",
    !drawDate && "draw date",
    !agentNumber && "agent number",
  ].filter((x): x is string => Boolean(x));
  return {
    valid,
    ticketNumber,
    drawDate,
    agentNumber,
    reason: valid ? "" : `couldn't read ${missing.join(", ")}`,
    raw: parses.map((p) => p.raw).join("\n--- variant ---\n"),
  };
}

/**
 * OCR a ticket photo across several enhanced variants and vote per field. A
 * single Tesseract worker is reused for all passes. Voting plus the parser's
 * hex correction make the read far more robust to faint thermal print than any
 * single pass would be.
 *
 * Loaded lazily so Tesseract (and its worker/wasm) never touches the server
 * bundle and only downloads when the user actually scans.
 */
export async function scanTicket(
  file: File,
  onProgress?: ScanProgress,
): Promise<ParsedTicket> {
  const { createWorker, PSM } = await import("tesseract.js");
  let variantIndex = 0;
  const worker = await createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => {
      const base = variantIndex / VARIANTS.length;
      if (m.status === "recognizing text") {
        onProgress?.(base + m.progress / VARIANTS.length, "Reading ticket");
      } else {
        onProgress?.(base, "Preparing OCR engine");
      }
    },
  });

  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const parses: ParsedTicket[] = [];
    for (variantIndex = 0; variantIndex < VARIANTS.length; variantIndex++) {
      onProgress?.(variantIndex / VARIANTS.length, "Enhancing image");
      const canvas = await preprocess(file, VARIANTS[variantIndex]);
      const { data } = await worker.recognize(canvas);
      parses.push(parseTicket(data.text));
    }
    return combine(parses);
  } finally {
    await worker.terminate();
  }
}
