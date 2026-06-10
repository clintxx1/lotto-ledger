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

function correctHexGroup(group: string): string {
  return group
    .toUpperCase()
    .split("")
    .map((ch) => (/[0-9A-F]/.test(ch) ? ch : (HEX_FIX[ch] ?? ch)))
    .join("");
}

/**
 * Ticket number: four 4-char groups, e.g. `0B84-535D-C05B-8A37`. It is the only
 * 4x4x4x4 token on the stub, so we take the last match (near the bottom) and
 * hex-correct each group.
 */
function findTicketNumber(text: string): string | null {
  const lastMatch = (source: string): string | null => {
    const re = new RegExp(source, "gi");
    let m: RegExpExecArray | null;
    let last: string | null = null;
    while ((m = re.exec(text)) !== null) {
      last = [m[1], m[2], m[3], m[4]].map(correctHexGroup).join("-");
    }
    return last;
  };
  return (
    lastMatch("([0-9A-Z]{4})-([0-9A-Z]{4})-([0-9A-Z]{4})-([0-9A-Z]{4})") ??
    lastMatch(
      "([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})[ \\t-]+([0-9A-Z]{4})",
    )
  );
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
 * Draw date, returned as ISO `YYYY-MM-DD`. Several dates can appear on a ticket,
 * so we prefer the one on the "Draw …" line, then the agent-number row, then the
 * first valid date. Matching real month names only stops a day-of-week like
 * "THU" from consuming the date's own digits.
 */
function findDrawDate(text: string): string | null {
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

/**
 * Extract the four target fields from raw OCR text. The image is treated as a
 * valid lotto ticket only when all three scannable fields parse cleanly — a
 * strict gate that rejects non-ticket images.
 */
export function parseTicket(rawText: string): ParsedTicket {
  const text = normalize(rawText);
  const ticketNumber = findTicketNumber(text);
  const agentNumber = findAgentNumber(text);
  const drawDate = findDrawDate(text);
  const valid = Boolean(ticketNumber && agentNumber && drawDate);
  const missing = [
    !ticketNumber && "ticket number",
    !drawDate && "draw date",
    !agentNumber && "agent number",
  ].filter((x): x is string => Boolean(x));
  return {
    valid,
    ticketNumber: ticketNumber ?? "",
    drawDate: drawDate ?? "",
    agentNumber: agentNumber ?? "",
    reason: valid ? "" : `couldn't read ${missing.join(", ")}`,
    raw: rawText,
  };
}
