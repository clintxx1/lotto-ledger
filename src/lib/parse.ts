import { MONTHS } from "./date";
import type { ParsedTicket } from "./types";

/** Normalize OCR quirks (odd dashes, runs of spaces) without losing line breaks. */
function normalize(text: string): string {
  return text
    .replace(/[‐-―−]/g, "-") // hyphen/dash/minus variants -> "-"
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

// Ticket numbers are hexadecimal (0-9, A-F). Characters outside that set can
// only be OCR errors, so map them back to the digit/letter they resemble.
// Valid hex characters (incl. B and D) are deliberately left untouched.
const HEX_FIX: Record<string, string> = {
  O: "0", Q: "0", I: "1", L: "1", "|": "1", Z: "2", S: "5", G: "6", T: "7",
};

function correctHex(s: string): string {
  return s
    .toUpperCase()
    .split("")
    .map((ch) => (/[0-9A-F]/.test(ch) ? ch : (HEX_FIX[ch] ?? ch)))
    .join("");
}

const group4 = (hex16: string): string =>
  `${hex16.slice(0, 4)}-${hex16.slice(4, 8)}-${hex16.slice(8, 12)}-${hex16.slice(12, 16)}`;

/**
 * Ticket number: 16 hex chars in four groups, e.g. `0B84-535D-C05B-8A37`.
 * First the strict 4×4×4×4 pattern (dash/space separated); if that fails
 * (e.g. OCR split a group with a stray space — "…-4E 74-…"), fall back to any
 * single line that compacts to exactly 16 hex characters. The ticket number is
 * near the bottom, so the last match wins.
 */
function findTicketNumber(text: string): string | null {
  const lastStrict = (source: string): string | null => {
    const re = new RegExp(source, "gi");
    let m: RegExpExecArray | null;
    let last: string | null = null;
    while ((m = re.exec(text)) !== null) {
      last = group4(correctHex(m[1] + m[2] + m[3] + m[4]));
    }
    return last;
  };
  const strict =
    lastStrict("([0-9A-Z]{4})-([0-9A-Z]{4})-([0-9A-Z]{4})-([0-9A-Z]{4})") ??
    lastStrict(
      "([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})",
    );
  if (strict) return strict;

  let fallback: string | null = null;
  for (const line of text.split("\n")) {
    const compact = correctHex(line.replace(/[^0-9A-Za-z]/g, ""));
    if (compact.length === 16 && /^[0-9A-F]{16}$/.test(compact)) {
      fallback = group4(compact);
    }
  }
  return fallback;
}

/**
 * Agent number: 3-4-1 digits, e.g. `413-0131-7`. The lookarounds keep us from
 * latching onto a slice of a longer number, and naturally drop a leading token
 * like `35DA`.
 */
function findAgentNumber(text: string): string | null {
  const dash = text.match(/(?<!\d)(\d{3})-(\d{4})-(\d)(?!\d)/);
  if (dash) return `${dash[1]}-${dash[2]}-${dash[3]}`;
  const loose = text.match(/(?<!\d)(\d{3})[ \t-]+(\d{4})[ \t-]+(\d)(?!\d)/);
  if (loose) return `${loose[1]}-${loose[2]}-${loose[3]}`;
  return null;
}

/**
 * Date, returned as ISO `YYYY-MM-DD`. Several dates can appear, so prefer the
 * "Draw …" line (ticket draw date), then the agent-number row, then the first
 * valid date. Matching real month names only stops a day-of-week like "THU"
 * from consuming the date's own digits.
 */
function findDate(text: string): string | null {
  const monthAlt = MONTHS.join("|");
  const found: { value: string; line: string }[] = [];
  for (const line of text.split("\n")) {
    const re = new RegExp(
      `(\\d{1,2})[ \\t-]+(${monthAlt})[ \\t-]+(\\d{2,4})`,
      "gi",
    );
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      const mi = MONTHS.indexOf(m[2].toLowerCase());
      if (mi < 0) continue;
      const yyyy = m[3].length >= 4 ? Number(m[3]) : 2000 + Number(m[3]);
      const value = `${yyyy}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      found.push({ value, line: line.toLowerCase() });
    }
  }
  if (found.length === 0) return null;
  return (
    found.find((f) => f.line.includes("draw"))?.value ??
    found.find((f) => /\d{3}[ \t-]+\d{4}[ \t-]+\d/.test(f.line))?.value ??
    found[0].value
  );
}

/** A validation slip is identified by a "PAY <amount>" line. */
function isValidation(text: string): boolean {
  return /PAY[\s.:]*[P₱]?\s*\d/i.test(text);
}

/**
 * Winnings amount from a "PAY P20,000.00" line, normalized to "20,000". OCR
 * mangles thousands separators (commas ↔ periods, stray spaces), so we drop the
 * trailing cents group and keep only the integer pesos.
 */
function findAmount(text: string): string {
  const m = text.match(/PAY[\s.:]*[P₱]?\s*([0-9][0-9., \t]*)/i);
  if (!m) return "";
  const cleaned = m[1].replace(/[ \t]/g, "").replace(/[.,]\d{2}$/, "");
  const digits = cleaned.replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("en-US") : "";
}

/**
 * Extract fields from raw OCR text. A play ticket needs ticket #, agent # and
 * draw date; a validation slip needs ticket #, agent # and validation date
 * (amount is best-effort). Anything else is rejected as not-a-ticket.
 */
export function parseTicket(rawText: string): ParsedTicket {
  const text = normalize(rawText);
  const ticketNumber = findTicketNumber(text);
  const agentNumber = findAgentNumber(text);
  const date = findDate(text);
  const validation = isValidation(text);

  const kind = validation ? "validation" : "ticket";
  const drawDate = validation ? "" : (date ?? "");
  const validationDate = validation ? (date ?? "") : "";
  const amount = validation ? findAmount(text) : "";

  const primaryDate = validation ? validationDate : drawDate;
  const valid = Boolean(ticketNumber && agentNumber && primaryDate);
  const missing = [
    !ticketNumber && "ticket number",
    !primaryDate && (validation ? "validation date" : "draw date"),
    !agentNumber && "agent number",
  ].filter((x): x is string => Boolean(x));

  return {
    kind,
    valid,
    ticketNumber: ticketNumber ?? "",
    drawDate,
    agentNumber: agentNumber ?? "",
    validationDate,
    amount,
    reason: valid ? "" : `couldn't read ${missing.join(", ")}`,
    raw: rawText,
  };
}
