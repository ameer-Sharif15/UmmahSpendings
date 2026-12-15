"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  FileDown,
  Search,
  Pencil,
  Trash2,
  Loader2,
  AlertCircle,
  Receipt,
  X,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import type { ExpenseDTO } from "@/models/Expense";
import {
  computeExpenseTotals,
  formatDateGroupLabel,
  formatNaira,
  formatTimeShort,
  getLagosDateKey,
  type HistoryPeriod,
} from "@/lib/format";
import {
  fetchWithTimeout,
  filterExpensesLocally,
  readCachedExpenses,
  removeCachedExpense,
  syncExpensesFromBackend,
  upsertCachedExpense,
} from "@/lib/expenseCache";
import { generateExpensesPdfReport } from "@/lib/pdf";
import { EditExpenseModal } from "@/components/EditExpenseModal";
import { PaginationControls } from "@/components/PaginationControls";

const PAGE_SIZE = 8;

const PERIOD_OPTIONS: {
  key: HistoryPeriod;
  label: string;
}[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All Time" },
];

export function HistoryDashboard() {
  const [period, setPeriod] = useState<HistoryPeriod>("month");
  const [searchQuery, setSearchQuery] = useState("");
  const [allExpenses, setAllExpenses] = useState<ExpenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);

  const pdfMenuRef = useRef<HTMLDivElement>(null);

  const totals = useMemo(
    () => computeExpenseTotals(allExpenses),
    [allExpenses]
  );

  const expenses = useMemo(
    () => filterExpensesLocally(allExpenses, period, searchQuery),
    [allExpenses, period, searchQuery]
  );

  const totalPages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [period, searchQuery]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (!pdfMenuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        pdfMenuRef.current &&
        !pdfMenuRef.current.contains(event.target as Node)
      ) {
        setPdfMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPdfMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [pdfMenuOpen]);

  const paginatedExpenses = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return expenses.slice(start, start + PAGE_SIZE);
  }, [expenses, safePage]);

  const syncHistory = useCallback(async (force: boolean = false) => {
    setError(null);
    if (force) {
      setSyncing(true);
    }

    try {
      const fresh = await syncExpensesFromBackend({ force });
      setAllExpenses(fresh);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while loading history."
      );
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const cached = readCachedExpenses();
    if (cached) {
      setAllExpenses(cached.expenses);
      setLoading(false);
      if (!cached.isFresh) {
        void syncHistory(false);
      }
      return;
    }

    void syncHistory(false);
  }, [syncHistory]);

  const activeListTotal = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses]
  );

  // Group current page's expenses by day (Africa/Lagos) with daily subtotal
  const groupedExpenses = useMemo(() => {
    const map = new Map<
      string,
      { label: string; total: number; items: ExpenseDTO[] }
    >();

    for (const item of paginatedExpenses) {
      const key = getLagosDateKey(item.date);
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        existing.total += item.amount;
      } else {
        map.set(key, {
          label: formatDateGroupLabel(item.date),
          total: item.amount,
          items: [item],
        });
      }
    }

    return Array.from(map.entries()).map(([key, group]) => ({
      key,
      ...group,
    }));
  }, [paginatedExpenses]);

  function handleGeneratePdf(targetPeriod: HistoryPeriod) {
    setPdfMenuOpen(false);
    setExportingPdf(true);
    try {
      const activeSearch =
        targetPeriod === period ? searchQuery.trim() : "";
      const reportExpenses = filterExpensesLocally(
        allExpenses,
        targetPeriod,
        activeSearch
      );
      generateExpensesPdfReport({
        expenses: reportExpenses,
        period: targetPeriod,
        searchQuery: activeSearch,
      });
    } finally {
      setTimeout(() => setExportingPdf(false), 300);
    }
  }

  async function handleDelete(item: ExpenseDTO) {
    const confirmed = window.confirm(
      `Delete "${item.name}" (${formatNaira(item.amount)})?`
    );
    if (!confirmed) return;

    setDeletingId(item._id);
    try {
      const res = await fetchWithTimeout(`/api/expenses/${item._id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAllExpenses(removeCachedExpense(item._id));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while deleting expense."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function handleExpenseUpdated(updated: ExpenseDTO) {
    setAllExpenses(upsertCachedExpense(updated));
  }

  function getCardValues(key: HistoryPeriod) {
    if (key === "today") {
      return { total: totals.today, count: totals.todayCount };
    }
    if (key === "week") {
      return { total: totals.week, count: totals.weekCount };
    }
    if (key === "month") {
      return { total: totals.month, count: totals.monthCount };
    }
    return { total: totals.all, count: totals.allCount };
  }

  const activePeriodLabel =
    period === "today"
      ? "Today"
      : period === "week"
        ? "This Week"
        : period === "month"
          ? "This Month"
          : "All Time";

  return (
    <div className="space-y-5">
      {/* Page Title & PDF Report Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Expense History
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Review totals by period and download a PDF report anytime.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void syncHistory(true)}
            disabled={syncing}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-3 sm:py-2.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 font-semibold text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            title="Refresh from server"
          >
            <RefreshCw
              className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
            />
            <span className="sm:hidden">Sync</span>
          </button>

          <div className="relative flex-1 sm:flex-none" ref={pdfMenuRef}>
            <button
              type="button"
              onClick={() => setPdfMenuOpen((prev) => !prev)}
              disabled={loading || exportingPdf}
              aria-expanded={pdfMenuOpen}
              aria-haspopup="menu"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>Download PDF Report</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  pdfMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {pdfMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-40"
              >
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Choose Report Period
                  </p>
                </div>
                {PERIOD_OPTIONS.map((opt) => {
                  const { total, count } = getCardValues(opt.key);
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="menuitem"
                      onClick={() => handleGeneratePdf(opt.key)}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {opt.label}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {count} {count === 1 ? "entry" : "entries"}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-800">
                        {formatNaira(total)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Period Summary Cards: Today | This Week | This Month | All Time */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {PERIOD_OPTIONS.map((opt) => {
          const isActive = period === opt.key;
          const { total, count } = getCardValues(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPeriod(opt.key)}
              className={`text-left rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
                isActive
                  ? "bg-emerald-800 border-emerald-800 text-white shadow-md shadow-emerald-950/15"
                  : "bg-white border-slate-200/90 text-slate-900 hover:border-emerald-300"
              }`}
            >
              <div
                className={`text-[11px] sm:text-xs font-semibold uppercase tracking-wide ${
                  isActive ? "text-emerald-200" : "text-slate-500"
                }`}
              >
                {opt.label}
              </div>
              <div className="text-base sm:text-xl font-extrabold mt-1 truncate">
                {formatNaira(total)}
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  isActive ? "text-emerald-200/90" : "text-slate-400"
                }`}
              >
                {count} {count === 1 ? "entry" : "entries"}
              </div>
            </button>
          );
        })}
      </section>

      {/* Search Bar & Filtered Subtotal */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by expense name or note..."
            className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-9 py-2.5 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 px-1 sm:px-2 text-xs text-slate-600 shrink-0">
          <span>
            Showing{" "}
            <strong className="text-slate-900">{expenses.length}</strong>{" "}
            {expenses.length === 1 ? "item" : "items"}:
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold text-sm">
            {formatNaira(activeListTotal)}
          </span>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start justify-between gap-3 text-sm text-red-800">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Could not sync history</p>
              <p className="text-red-700 text-xs mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void syncHistory(true)}
            disabled={syncing}
            className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
          >
            {syncing ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      {/* Date-Grouped Expense List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-18 rounded-2xl bg-white border border-slate-200/70 animate-pulse"
            />
          ))}
        </div>
      ) : groupedExpenses.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
            <Receipt className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-800">
            No expenses found for {activePeriodLabel.toLowerCase()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {searchQuery.trim()
              ? `No entries matched "${searchQuery.trim()}".`
              : "Expenses you record will appear here grouped by date."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedExpenses.map((group) => (
            <div key={group.key} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {group.label}
                </h2>
                <span className="text-xs font-bold text-emerald-800">
                  {formatNaira(group.total)}
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map((item) => (
                  <article
                    key={item._id}
                    className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3.5 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                        <span>{formatTimeShort(item.date)}</span>
                        {item.note && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[210px] sm:max-w-xs text-slate-600">
                              {item.note}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-bold text-emerald-800 text-sm sm:text-base mr-1">
                        {formatNaira(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingExpense(item)}
                        className="p-2 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                        aria-label={`Edit ${item.name}`}
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        disabled={deletingId === item._id}
                        className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                        aria-label={`Delete ${item.name}`}
                        title="Delete"
                      >
                        {deletingId === item._id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}

          <PaginationControls
            currentPage={safePage}
            totalItems={expenses.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <EditExpenseModal
        expense={editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={handleExpenseUpdated}
      />
    </div>
  );
}
