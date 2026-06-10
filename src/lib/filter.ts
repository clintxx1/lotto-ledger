import type { TicketRow } from "./types";

/** Filter state for the columns that support filtering (Reason is excluded). */
export type Filters = {
  occurrence: string; // "" = all
  amountMin: string;
  amountMax: string;
  drawFrom: string; // ISO YYYY-MM-DD
  drawTo: string;
  validationFrom: string;
  validationTo: string;
};

export const EMPTY_FILTERS: Filters = {
  occurrence: "",
  amountMin: "",
  amountMax: "",
  drawFrom: "",
  drawTo: "",
  validationFrom: "",
  validationTo: "",
};

export function activeFilterCount(f: Filters): number {
  return Object.values(f).filter((v) => v.trim() !== "").length;
}

function amountNumber(s: string): number {
  if (!s.trim()) return NaN; // empty (e.g. a plain ticket) is "no amount", not 0
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

/** Distinct occurrence values present in the data, sorted by their number. */
export function distinctOccurrences(rows: TicketRow[]): string[] {
  const set = new Set(rows.map((r) => r.occurrence).filter(Boolean));
  return [...set].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
}

/**
 * Apply the search box (ticket # + agent #) and the column filters. ISO date
 * strings compare correctly as plain strings, so date ranges are lexical.
 */
export function filterRows(
  rows: TicketRow[],
  search: string,
  f: Filters,
): TicketRow[] {
  const q = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (q && !`${row.ticketNumber} ${row.agentNumber}`.toLowerCase().includes(q)) {
      return false;
    }
    if (f.occurrence && row.occurrence !== f.occurrence) return false;

    if (f.amountMin || f.amountMax) {
      const amt = amountNumber(row.amountOfWinnings);
      if (Number.isNaN(amt)) return false; // no amount -> excluded by an amount filter
      if (f.amountMin && amt < amountNumber(f.amountMin)) return false;
      if (f.amountMax && amt > amountNumber(f.amountMax)) return false;
    }

    if (f.drawFrom && (!row.drawDate || row.drawDate < f.drawFrom)) return false;
    if (f.drawTo && (!row.drawDate || row.drawDate > f.drawTo)) return false;
    if (f.validationFrom && (!row.validationDate || row.validationDate < f.validationFrom)) {
      return false;
    }
    if (f.validationTo && (!row.validationDate || row.validationDate > f.validationTo)) {
      return false;
    }
    return true;
  });
}
