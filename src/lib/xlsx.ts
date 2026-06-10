import { isoToDate, toISODate } from "./date";
import type { TicketRow } from "./types";

const HEADERS = [
  "TICKET NUMBER",
  "DRAW DATE",
  "AGENT NUMBER",
  "TICKET OCCURRENCE",
  "AMOUNT OF WINNINGS",
  "VALIDATION DATE",
  "REASON",
] as const;

const WIDTHS = [22, 12, 16, 16, 18, 14, 16];
// 1-based column indexes (header is row 1).
const DRAW_COL = 2;
const AMOUNT_COL = 5;
const VALIDATION_COL = 6;

/** "20,000" -> 20000 (number) for a real Excel cell; "" stays empty. */
function amountValue(s: string): number | string {
  if (!s.trim()) return "";
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : s;
}

/** Build and download the ledger as an .xlsx with a native, styled Excel table. */
export async function exportRows(rows: TicketRow[]): Promise<void> {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  wb.creator = "LottoLedger";
  const ws = wb.addWorksheet("Tickets");

  ws.addTable({
    name: "Tickets",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: HEADERS.map((name) => ({ name, filterButton: true })),
    rows: rows.map((r) => [
      r.ticketNumber,
      isoToDate(r.drawDate) ?? "",
      r.agentNumber,
      r.occurrence,
      amountValue(r.amountOfWinnings),
      isoToDate(r.validationDate) ?? "",
      r.reason,
    ]),
  });

  WIDTHS.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  for (let i = 0; i < rows.length; i++) {
    const rowNo = i + 2;
    for (const col of [DRAW_COL, VALIDATION_COL]) {
      const cell = ws.getCell(rowNo, col);
      if (cell.value instanceof Date) cell.numFmt = "m/d/yyyy";
    }
    const amt = ws.getCell(rowNo, AMOUNT_COL);
    if (typeof amt.value === "number") amt.numFmt = "#,##0";
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const stamp = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `lottoledger-${stamp}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Read rows from an existing spreadsheet (.xlsx/.xls/.csv) to seed the ledger. */
export async function importRows(file: File): Promise<Omit<TicketRow, "id">[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: "",
  });

  const get = (row: Record<string, unknown>, header: string): unknown => {
    for (const key of Object.keys(row)) {
      if (key.trim().toUpperCase() === header) return row[key];
    }
    return "";
  };
  const text = (v: unknown): string =>
    typeof v === "number" ? v.toLocaleString("en-US") : String(v).trim();

  return json
    .map((row) => ({
      ticketNumber: String(get(row, "TICKET NUMBER")).trim(),
      drawDate: toISODate(get(row, "DRAW DATE")),
      agentNumber: String(get(row, "AGENT NUMBER")).trim(),
      occurrence:
        String(get(row, "TICKET OCCURRENCE")).trim().toUpperCase() || "1ST",
      amountOfWinnings: text(get(row, "AMOUNT OF WINNINGS")),
      validationDate: toISODate(get(row, "VALIDATION DATE")),
      reason: String(get(row, "REASON")).trim(),
    }))
    .filter(
      (r) =>
        r.ticketNumber || r.agentNumber || r.drawDate || r.validationDate || r.amountOfWinnings,
    );
}
