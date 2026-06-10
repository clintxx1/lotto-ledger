import type { TicketRow } from "./types";

const KEY = "lottoledger.rows.v1";

/** Load saved rows from localStorage (returns [] on SSR or bad data). */
export function loadRows(): TicketRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is TicketRow =>
        !!r &&
        typeof r === "object" &&
        typeof (r as TicketRow).id === "string" &&
        typeof (r as TicketRow).ticketNumber === "string",
    );
  } catch {
    return [];
  }
}

/** Persist rows to localStorage (no-op on SSR / quota errors). */
export function saveRows(rows: TicketRow[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* ignore quota / private-mode errors */
  }
}
