"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Plus,
  Loader2,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  ArrowRight,
  AlertCircle,
  Receipt,
  Calendar,
  RefreshCw,
  FileDown,
} from "lucide-react";
import type { ExpenseDTO } from "@/models/Expense";
import {
  computeExpenseTotals,
  formatNaira,
  formatTimeShort,
  formatTodayHeading,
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

export function TodayDashboard() {
  const [allExpenses, setAllExpenses] = useState<ExpenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Quick-add form state (date is stamped automatically on submit!)
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Edit / Delete / Pagination / PDF state
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportingPdf, setExportingPdf] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const totals = useMemo(
    () => computeExpenseTotals(allExpenses),
    [allExpenses]
  );

  const expenses = useMemo(
    () => filterExpensesLocally(allExpenses, "today"),
    [allExpenses]
  );

  const totalPages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedExpenses = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return expenses.slice(start, start + PAGE_SIZE);
  }, [expenses, safePage]);

  const syncData = useCallback(async (force: boolean = false) => {
    setLoadError(null);
    if (force) {
      setSyncing(true);
    }

    try {
      const fresh = await syncExpensesFromBackend({ force });
      setAllExpenses(fresh);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Network error while loading expenses."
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
        void syncData(false);
      }
      return;
    }

    void syncData(false);
  }, [syncData]);

  async function handleRecordExpense(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const trimmedName = name.trim();
    const numericAmount = Number(amount.replace(/,/g, ""));

    if (!trimmedName) {
      setFormError("Please enter what you spent on.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError("Please enter a valid amount greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetchWithTimeout("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          amount: numericAmount,
          note: note.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Could not record expense.");
        return;
      }

      if (data.expense) {
        setAllExpenses(upsertCachedExpense(data.expense));
        setCurrentPage(1);
      }

      setName("");
      setAmount("");
      setNote("");
      setLoadError(null);
      setSuccessMessage(`Saved ${trimmedName} (${formatNaira(numericAmount)})`);

      // Clear toast after 3 seconds
      setTimeout(() => {
        setSuccessMessage((prev) =>
          prev?.includes(trimmedName) ? null : prev
        );
      }, 3000);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Network error while saving expense."
      );
    } finally {
      setSubmitting(false);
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
      setLoadError(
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

  function handleDownloadTodayPdf() {
    setExportingPdf(true);
    try {
      generateExpensesPdfReport({
        expenses,
        period: "today",
      });
    } finally {
      setTimeout(() => setExportingPdf(false), 300);
    }
  }

  return (
    <div className="space-y-5">
      {/* HERO: Total Spending of the Day */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-800 to-emerald-950 text-white p-5 sm:p-6 shadow-lg shadow-emerald-950/15 relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-amber-400/10 pointer-events-none" />
        <div className="absolute -right-2 bottom-0 w-24 h-24 rounded-full bg-emerald-500/10 pointer-events-none" />

        <div className="relative">
          <div className="flex items-center justify-between gap-2 text-emerald-200 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              {formatTodayHeading()}
            </span>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-white text-[11px] font-semibold">
                {totals.todayCount}{" "}
                {totals.todayCount === 1 ? "item" : "items"} today
              </span>
              <button
                type="button"
                onClick={() => void syncData(true)}
                disabled={syncing}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-emerald-100 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Sync with server"
                title="Refresh from server"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
                />
              </button>
            </div>
          </div>

          <p className="text-emerald-100 text-sm font-medium mt-3">
            Total Spent Today
          </p>
          <div className="text-4xl sm:text-5xl font-extrabold tracking-tight mt-0.5">
            {loading ? (
              <span className="inline-block h-10 w-40 rounded-lg bg-white/15 animate-pulse align-middle" />
            ) : (
              formatNaira(totals.today)
            )}
          </div>

          {/* Quick mini summary footer */}
          <div className="mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4 text-emerald-100">
              <div>
                <span className="text-emerald-300/90">This Week: </span>
                <span className="font-bold text-white">
                  {formatNaira(totals.week)}
                </span>
              </div>
              <div className="hidden xs:block sm:block">
                <span className="text-emerald-300/90">This Month: </span>
                <span className="font-bold text-white">
                  {formatNaira(totals.month)}
                </span>
              </div>
            </div>

            <Link
              href="/history"
              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold shrink-0"
            >
              History & PDF
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Database / Network Error Banner */}
      {loadError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-start justify-between gap-3 text-sm text-red-800">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to sync with database</p>
              <p className="text-red-700 text-xs mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void syncData(true)}
            disabled={syncing}
            className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
          >
            {syncing ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      {/* QUICK RECORD EXPENSE FORM */}
      <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-bold text-slate-900">
            Record New Expense
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
            <Clock className="w-3 h-3" />
            Auto date on submit
          </span>
        </div>

        <form onSubmit={handleRecordExpense} className="space-y-3.5">
          {formError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
              {formError}
            </div>
          )}

          {successMessage && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-800 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              {successMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div className="sm:col-span-3">
              <label
                htmlFor="expense-name"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Expense Name *
              </label>
              <input
                ref={nameInputRef}
                id="expense-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Lunch, Handout, Shuttle"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 outline-none"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="expense-amount"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
              >
                Amount (₦) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold">
                  ₦
                </span>
                <input
                  id="expense-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="1500"
                  className="w-full rounded-xl border border-slate-300 pl-8 pr-3.5 py-3 text-slate-900 font-semibold placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 outline-none"
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="expense-note"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1"
            >
              Note <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="expense-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Short note or detail..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-base shadow-md shadow-emerald-900/10 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Plus className="w-5 h-5" />
                Record Expense
              </>
            )}
          </button>
        </form>
      </section>

      {/* TODAY'S RECORDED EXPENSES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Today&apos;s Expenses
          </h3>
          <div className="flex items-center gap-2">
            {expenses.length > 0 && (
              <span className="text-xs font-semibold text-emerald-800">
                {formatNaira(totals.today)}
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadTodayPdf}
              disabled={loading || exportingPdf}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              title="Download Today's PDF report"
            >
              {exportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>Today&apos;s PDF</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-18 rounded-2xl bg-white border border-slate-200/70 animate-pulse"
              />
            ))}
          </div>
        ) : expenses.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
              <Receipt className="w-6 h-6" />
            </div>
            <p className="font-semibold text-slate-800">
              No expenses recorded today yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Fill in the name &amp; amount above and tap Record Expense.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {paginatedExpenses.map((item) => (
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
                        <span className="truncate max-w-[220px] sm:max-w-xs text-slate-600">
                          {item.note}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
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

            <PaginationControls
              currentPage={safePage}
              totalItems={expenses.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </section>

      <EditExpenseModal
        expense={editingExpense}
        onClose={() => setEditingExpense(null)}
        onSaved={handleExpenseUpdated}
      />
    </div>
  );
}
