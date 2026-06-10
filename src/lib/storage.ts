import type { TicketRow } from "./types";

const KEY = "lottoledger.rows.v1";

type LooseRow = Partial<TicketRow> & { id: string; ticketNumber: string };

/** Coerce a stored object into a complete row (defaults for any missing field). */
function normalize(r: LooseRow): TicketRow {
  return {
    id: r.id,
    ticketNumber: r.ticketNumber ?? "",
    drawDate: r.drawDate ?? "",
    agentNumber: r.agentNumber ?? "",
    occurrence: r.occurrence ?? "1ST",
    amountOfWinnings: r.amountOfWinnings ?? "",
    validationDate: r.validationDate ?? "",
    reason: r.reason ?? "",
  };
}

/** Load saved rows from localStorage (returns [] on SSR or bad data). */
export function loadRows(): TicketRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is LooseRow =>
          !!r &&
          typeof r === "object" &&
          typeof (r as LooseRow).id === "string" &&
          typeof (r as LooseRow).ticketNumber === "string",
      )
      .map(normalize);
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
