"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileUp, Plus, Ticket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { LedgerControls } from "@/components/LedgerControls";
import { Pagination } from "@/components/Pagination";
import { TicketTable } from "@/components/TicketTable";
import { UploadZone } from "@/components/UploadZone";
import { isoToDisplay } from "@/lib/date";
import {
  distinctOccurrences,
  EMPTY_FILTERS,
  filterRows,
  type Filters,
} from "@/lib/filter";
import { scanTicket } from "@/lib/ocr";
import { toOrdinal } from "@/lib/ordinal";
import { loadRows, saveRows } from "@/lib/storage";
import type { TicketRow } from "@/lib/types";
import { exportRows, importRows } from "@/lib/xlsx";

const btnSecondary =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const btnPrimary =
  "inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";

const PAGE_SIZES = [25, 50, 100];

export default function Home() {
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("Reading ticket");

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  // Mirror of `rows` for reads inside async handlers (avoids stale closures).
  const rowsRef = useRef<TicketRow[]>([]);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = loadRows();
    setRows(saved);
    rowsRef.current = saved;
    setHydrated(true);
  }, []);

  useEffect(() => {
    rowsRef.current = rows;
    if (hydrated) saveRows(rows);
  }, [rows, hydrated]);

  // Search/filter the full set, then paginate the result.
  const filtered = useMemo(
    () => filterRows(rows, search, filters),
    [rows, search, filters],
  );
  const occurrences = useMemo(() => distinctOccurrences(rows), [rows]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paged = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );

  // Reset to the first page whenever the result set or page size changes.
  useEffect(() => {
    setPage(1);
  }, [search, filters, pageSize]);

  async function handleFile(file: File) {
    setBusy(true);
    setProgress(0);
    try {
      const parsed = await scanTicket(file, (fraction, label) => {
        setProgress(fraction);
        setProgressLabel(label);
      });

      if (!parsed.valid) {
        toast.error("Not a valid lotto ticket", {
          description: `${parsed.reason}. Try a sharper, straight-on photo of the whole stub.`,
        });
        return;
      }

      const isValidation = parsed.kind === "validation";
      const sameCount = rowsRef.current.filter(
        (r) => r.ticketNumber === parsed.ticketNumber,
      ).length;
      const occurrence = toOrdinal(sameCount + 1);
      const row: TicketRow = {
        id: crypto.randomUUID(),
        ticketNumber: parsed.ticketNumber,
        drawDate: parsed.drawDate,
        agentNumber: parsed.agentNumber,
        occurrence,
        amountOfWinnings: parsed.amount,
        validationDate: parsed.validationDate,
        reason: isValidation ? "Quality Control" : "",
      };
      setRows((prev) => [...prev, row]);
      toast.success(isValidation ? "Validation imported" : "Ticket imported", {
        description: isValidation
          ? `${parsed.ticketNumber} · ${isoToDisplay(parsed.validationDate)}${parsed.amount ? ` · ₱${parsed.amount}` : ""} · ${occurrence}`
          : `${parsed.ticketNumber} · ${isoToDisplay(parsed.drawDate)} · ${occurrence}`,
      });
    } catch (err) {
      console.error(err);
      toast.error("Couldn't read the image", {
        description: "Something went wrong during scanning. Please try again.",
      });
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }

  function handleUpdate(updated: TicketRow) {
    setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    toast.success("Row updated");
  }

  function handleDelete(ids: string[]) {
    setRows((prev) => prev.filter((r) => !ids.includes(r.id)));
    toast.success(ids.length > 1 ? `${ids.length} rows deleted` : "Row deleted");
  }

  function handleAddBlank() {
    setRows((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        ticketNumber: "",
        drawDate: "",
        agentNumber: "",
        occurrence: "1ST",
        amountOfWinnings: "",
        validationDate: "",
        reason: "",
      },
    ]);
  }

  function handleClearAll() {
    if (rows.length === 0) return;
    if (!window.confirm("Remove all rows from the ledger?")) return;
    setRows([]);
    toast.success("Ledger cleared");
  }

  async function handleExport() {
    try {
      // Export what's currently shown (search + filters applied), across all pages.
      await exportRows(filtered);
      const n = filtered.length;
      toast.success(
        `Downloaded ${n} row${n === 1 ? "" : "s"}${n < rows.length ? " (filtered)" : ""}`,
      );
    } catch (err) {
      console.error(err);
      toast.error("Export failed");
    }
  }

  async function handleImport(file: File) {
    try {
      const imported = await importRows(file);
      if (imported.length === 0) {
        toast.error("No ticket rows found in that file");
        return;
      }
      const withIds: TicketRow[] = imported.map((r) => ({
        id: crypto.randomUUID(),
        ...r,
      }));
      setRows((prev) => [...prev, ...withIds]);
      toast.success(
        `Imported ${withIds.length} row${withIds.length > 1 ? "s" : ""} from spreadsheet`,
      );
    } catch (err) {
      console.error(err);
      toast.error("Couldn't read that spreadsheet");
    }
  }

  return (
    <div className="min-h-full">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Ticket className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              LottoLedger
            </h1>
            <p className="text-sm text-slate-500">
              Snap a ticket → tidy spreadsheet
            </p>
          </div>
        </header>

        <section className="mb-8">
          <UploadZone
            onFile={handleFile}
            busy={busy}
            progress={progress}
            progressLabel={progressLabel}
          />
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-700">
                Current ledger
              </h2>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">
                {rows.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleAddBlank} className={btnSecondary}>
                <Plus className="h-4 w-4" /> Add row
              </button>
              <button
                onClick={() => importInputRef.current?.click()}
                className={btnSecondary}
              >
                <FileUp className="h-4 w-4" /> Import
              </button>
              <button
                onClick={handleClearAll}
                disabled={rows.length === 0}
                className={btnSecondary}
              >
                <Trash2 className="h-4 w-4" /> Clear
              </button>
              <button
                onClick={() => void handleExport()}
                disabled={filtered.length === 0}
                className={btnPrimary}
              >
                <Download className="h-4 w-4" /> Download .xlsx
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImport(f);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          {rows.length > 0 && (
            <LedgerControls
              search={search}
              onSearchChange={setSearch}
              filters={filters}
              onFiltersChange={setFilters}
              occurrences={occurrences}
              filteredCount={filtered.length}
              totalCount={rows.length}
            />
          )}

          <TicketTable rows={paged} onUpdate={handleUpdate} onDelete={handleDelete} />

          {filtered.length > PAGE_SIZES[0] && (
            <Pagination
              page={currentPage}
              pageCount={pageCount}
              pageSize={pageSize}
              total={filtered.length}
              pageSizeOptions={PAGE_SIZES}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          )}
        </section>

        <footer className="mt-10 text-center text-xs text-slate-400">
          Runs entirely in your browser · OCR by Tesseract.js · Your data never
          leaves this device
        </footer>
      </div>
    </div>
  );
}
