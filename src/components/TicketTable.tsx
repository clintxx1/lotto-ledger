"use client";

import { useState } from "react";
import { Check, Pencil, Trash2, TriangleAlert, X } from "lucide-react";
import { DatePicker } from "@/components/DatePicker";
import { cn } from "@/lib/cn";
import { isoToDisplay } from "@/lib/date";
import type { TicketRow } from "@/lib/types";

type FieldKey = keyof Omit<TicketRow, "id">;

type Props = {
  rows: TicketRow[];
  onUpdate: (row: TicketRow) => void;
  onDelete: (ids: string[]) => void;
};

const COLUMNS: { key: FieldKey; label: string; mono?: boolean; date?: boolean }[] = [
  { key: "ticketNumber", label: "Ticket Number", mono: true },
  { key: "drawDate", label: "Draw Date", date: true },
  { key: "agentNumber", label: "Agent Number", mono: true },
  { key: "occurrence", label: "Occurrence" },
  { key: "amountOfWinnings", label: "Amount of Winnings" },
  { key: "validationDate", label: "Validation Date", date: true },
  { key: "reason", label: "Reason" },
];

// Loose format checks; a non-empty value that fails its check is flagged. Fields
// without a pattern (e.g. reason) and empty values are never flagged — blanks are
// expected (a ticket has no validation columns, a validation has no draw date).
const FIELD_PATTERNS: Partial<Record<FieldKey, RegExp>> = {
  ticketNumber: /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/i,
  drawDate: /^\d{4}-\d{2}-\d{2}$/,
  agentNumber: /^\d{3}-\d{4}-\d$/,
  occurrence: /^\d+(ST|ND|RD|TH)$/i,
  amountOfWinnings: /^[\d,]+(\.\d{1,2})?$/,
  validationDate: /^\d{4}-\d{2}-\d{2}$/,
};

export function TicketTable({ rows, onUpdate, onDelete }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TicketRow | null>(null);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });
  }

  function startEdit(row: TicketRow) {
    setEditingId(row.id);
    setDraft({ ...row });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(null);
  }

  function saveEdit() {
    if (draft) onUpdate(draft);
    cancelEdit();
  }

  function deleteSelected() {
    onDelete([...selected]);
    setSelected(new Set());
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-700">No matching rows</p>
        <p className="mt-1 text-sm text-slate-400">
          Upload a ticket or validation photo above, or adjust your search and filters.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {selected.size > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-emerald-50 px-4 py-2.5">
          <span className="text-sm font-medium text-emerald-800">
            {selected.size} selected
          </span>
          <button
            onClick={deleteSelected}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700"
          >
            <Trash2 className="h-4 w-4" /> Delete selected
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="h-4 w-4 cursor-pointer accent-emerald-600"
                  aria-label="Select all rows on this page"
                />
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} className="whitespace-nowrap px-4 py-3">
                  {c.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const editing = editingId === row.id;
              return (
                <tr
                  key={row.id}
                  className={cn(
                    "border-b border-slate-100 transition-colors last:border-0",
                    selected.has(row.id) ? "bg-emerald-50/50" : "hover:bg-slate-50",
                  )}
                >
                  <td className="px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                      className="h-4 w-4 cursor-pointer accent-emerald-600"
                      aria-label="Select row"
                    />
                  </td>

                  {COLUMNS.map((c) => {
                    const value = row[c.key];
                    const pattern = FIELD_PATTERNS[c.key];
                    const off = !editing && value !== "" && !!pattern && !pattern.test(value);
                    const display = c.date ? isoToDisplay(value) : value;
                    return (
                      <td
                        key={c.key}
                        className={cn("px-4 py-2.5 align-middle", c.mono && "font-mono")}
                      >
                        {editing && draft ? (
                          c.date ? (
                            <DatePicker
                              value={draft[c.key]}
                              onChange={(v) => setDraft({ ...draft, [c.key]: v })}
                              className="min-w-40"
                            />
                          ) : (
                            <input
                              value={draft[c.key]}
                              onChange={(e) =>
                                setDraft({ ...draft, [c.key]: e.target.value })
                              }
                              className="w-full min-w-24 rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          )
                        ) : (
                          <span className="flex items-center gap-1.5 whitespace-nowrap text-slate-800">
                            {off && (
                              <TriangleAlert
                                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                                aria-label="Check this value"
                              />
                            )}
                            {display || <span className="text-slate-300">—</span>}
                          </span>
                        )}
                      </td>
                    );
                  })}

                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      {editing ? (
                        <>
                          <button
                            onClick={saveEdit}
                            title="Save"
                            className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            onClick={cancelEdit}
                            title="Cancel"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => startEdit(row)}
                            title="Edit"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => onDelete([row.id])}
                            title="Delete"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
