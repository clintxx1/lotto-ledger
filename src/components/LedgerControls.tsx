"use client";

import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { DateRangePicker } from "@/components/DateRangePicker";
import { cn } from "@/lib/cn";
import { activeFilterCount, EMPTY_FILTERS, type Filters } from "@/lib/filter";

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  occurrences: string[];
  filteredCount: number;
  totalCount: number;
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
const labelClass = "mb-1 block text-xs font-medium text-slate-500";

export function LedgerControls({
  search,
  onSearchChange,
  filters,
  onFiltersChange,
  occurrences,
  filteredCount,
  totalCount,
}: Props) {
  const [open, setOpen] = useState(false);
  // Local input value debounced into the parent's search (500ms) so filtering
  // doesn't run on every keystroke.
  const [query, setQuery] = useState(search);
  useEffect(() => {
    const t = setTimeout(() => onSearchChange(query), 500);
    return () => clearTimeout(t);
  }, [query, onSearchChange]);

  const active = activeFilterCount(filters);
  const isFiltered = active > 0 || search.trim() !== "";
  const set = (patch: Partial<Filters>) => onFiltersChange({ ...filters, ...patch });
  const clearSearch = () => {
    setQuery("");
    onSearchChange("");
  };

  return (
    <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ticket or agent number…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          {query && (
            <button
              onClick={clearSearch}
              title="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
            open || active > 0
              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
          )}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {active > 0 && (
            <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-xs font-semibold text-white">
              {active}
            </span>
          )}
        </button>

        <span className="ml-auto whitespace-nowrap text-xs text-slate-500">
          {isFiltered ? (
            <>
              <span className="font-semibold text-slate-700">{filteredCount}</span> of {totalCount}
            </>
          ) : (
            <>{totalCount} rows</>
          )}
        </span>
      </div>

      {open && (
        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelClass}>Occurrence</label>
              <select
                value={filters.occurrence}
                onChange={(e) => set({ occurrence: e.target.value })}
                className={inputClass}
              >
                <option value="">All</option>
                {occurrences.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Amount of winnings</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Min"
                  value={filters.amountMin}
                  onChange={(e) => set({ amountMin: e.target.value })}
                  className={inputClass}
                />
                <span className="text-slate-400">–</span>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Max"
                  value={filters.amountMax}
                  onChange={(e) => set({ amountMax: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Draw date</label>
              <DateRangePicker
                from={filters.drawFrom}
                to={filters.drawTo}
                onChange={(f, t) => set({ drawFrom: f, drawTo: t })}
              />
            </div>

            <div>
              <label className={labelClass}>Validation date</label>
              <DateRangePicker
                from={filters.validationFrom}
                to={filters.validationTo}
                onChange={(f, t) => set({ validationFrom: f, validationTo: t })}
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              onClick={() => onFiltersChange(EMPTY_FILTERS)}
              disabled={active === 0}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <X className="h-4 w-4" /> Clear all filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
