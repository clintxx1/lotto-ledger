import { isoToDate, toISODate } from "./date";
import type { TicketRow } from "./types";

const HEADERS = [
  "TICKET NUMBER",
  "DRAW DATE",
  "AGENT NUMBER",
  "TICKET OCCURRENCE",
] as const;

/**
 * Build and download the ledger as an .xlsx containing a native, styled Excel
 * table — coloured header, filter dropdowns, and banded rows (ExcelJS
 * `TableStyleMedium2`). The draw date is written as a real m/d/yyyy date.
 */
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
      isoToDate(r.drawDate),
      r.agentNumber,
      r.occurrence,
    ]),
  });

  const widths = [22, 14, 16, 18];
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  // Real date format on the Draw Date column (B), header is row 1.
  for (let i = 0; i < rows.length; i++) {
    const cell = ws.getCell(i + 2, 2);
    if (cell.value instanceof Date) cell.numFmt = "m/d/yyyy";
  }
  ws.getRow(1).height = 20;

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

  return json
    .map((row) => ({
      ticketNumber: String(get(row, "TICKET NUMBER")).trim(),
      drawDate: toISODate(get(row, "DRAW DATE")),
      agentNumber: String(get(row, "AGENT NUMBER")).trim(),
      occurrence:
        String(get(row, "TICKET OCCURRENCE")).trim().toUpperCase() || "1ST",
    }))
    .filter((r) => r.ticketNumber || r.agentNumber || r.drawDate);
}
