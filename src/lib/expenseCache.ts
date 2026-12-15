"use client";

import type { ExpenseDTO } from "@/models/Expense";
import { getLagosPeriodBounds, type HistoryPeriod } from "@/lib/format";

const CACHE_STORAGE_KEY = "ummah_spendings_expenses_cache_v1";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_TIMEOUT_MS = 15000;

interface StoredCache {
  expenses: ExpenseDTO[];
  syncedAt: number;
}

let memoryCache: StoredCache | null = null;
let inFlightSync: Promise<ExpenseDTO[]> | null = null;

function sortExpensesDesc(items: ExpenseDTO[]): ExpenseDTO[] {
  return [...items].sort((a, b) => {
    const dateDiff = Date.parse(b.date) - Date.parse(a.date);
    if (dateDiff !== 0) return dateDiff;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export function readCachedExpenses(): {
  expenses: ExpenseDTO[];
  syncedAt: number;
  isFresh: boolean;
} | null {
  if (memoryCache) {
    return {
      expenses: memoryCache.expenses,
      syncedAt: memoryCache.syncedAt,
      isFresh: Date.now() - memoryCache.syncedAt < CACHE_TTL_MS,
    };
  }

  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCache>;
    if (
      !Array.isArray(parsed.expenses) ||
      typeof parsed.syncedAt !== "number"
    ) {
      return null;
    }

    memoryCache = {
      expenses: sortExpensesDesc(parsed.expenses),
      syncedAt: parsed.syncedAt,
    };

    return {
      expenses: memoryCache.expenses,
      syncedAt: memoryCache.syncedAt,
      isFresh: Date.now() - memoryCache.syncedAt < CACHE_TTL_MS,
    };
  } catch {
    return null;
  }
}

export function writeCachedExpenses(
  expenses: ExpenseDTO[],
  syncedAt: number = Date.now()
): ExpenseDTO[] {
  const sorted = sortExpensesDesc(expenses);
  memoryCache = { expenses: sorted, syncedAt };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        CACHE_STORAGE_KEY,
        JSON.stringify(memoryCache)
      );
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }

  return sorted;
}

export function upsertCachedExpense(expense: ExpenseDTO): ExpenseDTO[] {
  const existing = readCachedExpenses()?.expenses ?? [];
  const filtered = existing.filter((item) => item._id !== expense._id);
  return writeCachedExpenses([expense, ...filtered], Date.now());
}

export function removeCachedExpense(id: string): ExpenseDTO[] {
  const existing = readCachedExpenses()?.expenses ?? [];
  const filtered = existing.filter((item) => item._id !== id);
  return writeCachedExpenses(filtered, Date.now());
}

export function clearExpenseCache(): void {
  memoryCache = null;
  inFlightSync = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(
        "Request timed out. Check your connection or MongoDB Atlas network access."
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function syncExpensesFromBackend(options?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<ExpenseDTO[]> {
  const force = options?.force ?? false;
  const cached = readCachedExpenses();

  if (!force && cached?.isFresh) {
    return cached.expenses;
  }

  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    const res = await fetchWithTimeout(
      "/api/expenses?period=all",
      { cache: "no-store" },
      options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
    );

    const data = await res.json().catch(() => ({}));

    if (res.status === 401) {
      clearExpenseCache();
      throw new Error("Session expired. Please sign in again.");
    }

    if (!res.ok) {
      throw new Error(
        typeof data.error === "string"
          ? data.error
          : "Failed to sync expenses from server."
      );
    }

    const expenses: ExpenseDTO[] = Array.isArray(data.expenses)
      ? data.expenses
      : [];
    return writeCachedExpenses(expenses, Date.now());
  })();

  try {
    return await inFlightSync;
  } finally {
    inFlightSync = null;
  }
}

export function filterExpensesLocally(
  expenses: ReadonlyArray<ExpenseDTO>,
  period: HistoryPeriod,
  query: string = ""
): ExpenseDTO[] {
  const { todayStart, todayEnd, weekStart, monthStart } =
    getLagosPeriodBounds();
  const todayStartMs = todayStart.getTime();
  const todayEndMs = todayEnd.getTime();
  const weekStartMs = weekStart.getTime();
  const monthStartMs = monthStart.getTime();
  const normalizedQuery = query.trim().toLowerCase();

  return expenses.filter((item) => {
    const ms = Date.parse(item.date);

    if (period === "today") {
      if (ms < todayStartMs || ms > todayEndMs) return false;
    } else if (period === "week") {
      if (ms < weekStartMs) return false;
    } else if (period === "month") {
      if (ms < monthStartMs) return false;
    }

    if (normalizedQuery) {
      const matchesName = item.name.toLowerCase().includes(normalizedQuery);
      const matchesNote = item.note.toLowerCase().includes(normalizedQuery);
      if (!matchesName && !matchesNote) return false;
    }

    return true;
  });
}
