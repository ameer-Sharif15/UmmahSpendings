export const APP_TIMEZONE = "Africa/Lagos"; // WAT (UTC+1, no DST)
const WAT_OFFSET_MS = 60 * 60 * 1000;

export type HistoryPeriod = "today" | "week" | "month" | "all";

/**
 * Returns UTC Date boundaries corresponding to Africa/Lagos (WAT, UTC+1)
 * so "Today", "This Week" (Mon-Sun), and "This Month" always match Abuja local time
 * even when deployed on Vercel UTC servers.
 */
export function getLagosPeriodBounds(now: Date = new Date()) {
  const watNow = new Date(now.getTime() + WAT_OFFSET_MS);
  const year = watNow.getUTCFullYear();
  const month = watNow.getUTCMonth();
  const day = watNow.getUTCDate();
  const dayOfWeek = watNow.getUTCDay(); // 0 = Sun, 1 = Mon, ...

  // Start of today in WAT converted back to UTC
  const todayStart = new Date(
    Date.UTC(year, month, day, 0, 0, 0, 0) - WAT_OFFSET_MS
  );
  const todayEnd = new Date(
    Date.UTC(year, month, day, 23, 59, 59, 999) - WAT_OFFSET_MS
  );

  // Start of this week (Monday 00:00 WAT)
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const weekStart = new Date(
    Date.UTC(year, month, day - diffToMonday, 0, 0, 0, 0) - WAT_OFFSET_MS
  );

  // Start of this month (1st of month 00:00 WAT)
  const monthStart = new Date(
    Date.UTC(year, month, 1, 0, 0, 0, 0) - WAT_OFFSET_MS
  );

  return { todayStart, todayEnd, weekStart, monthStart };
}

export interface ComputedExpenseTotals {
  today: number;
  todayCount: number;
  week: number;
  weekCount: number;
  month: number;
  monthCount: number;
  all: number;
  allCount: number;
}

export function computeExpenseTotals(
  items: ReadonlyArray<{ amount: number; date: string | Date }>,
  now: Date = new Date()
): ComputedExpenseTotals {
  const { todayStart, todayEnd, weekStart, monthStart } =
    getLagosPeriodBounds(now);
  const todayStartMs = todayStart.getTime();
  const todayEndMs = todayEnd.getTime();
  const weekStartMs = weekStart.getTime();
  const monthStartMs = monthStart.getTime();

  const totals: ComputedExpenseTotals = {
    today: 0,
    todayCount: 0,
    week: 0,
    weekCount: 0,
    month: 0,
    monthCount: 0,
    all: 0,
    allCount: 0,
  };

  for (const item of items) {
    const ms =
      typeof item.date === "string"
        ? Date.parse(item.date)
        : item.date.getTime();
    const amount = item.amount;

    totals.all += amount;
    totals.allCount += 1;

    if (ms >= todayStartMs && ms <= todayEndMs) {
      totals.today += amount;
      totals.todayCount += 1;
    }
    if (ms >= weekStartMs) {
      totals.week += amount;
      totals.weekCount += 1;
    }
    if (ms >= monthStartMs) {
      totals.month += amount;
      totals.monthCount += 1;
    }
  }

  return totals;
}

export function formatNaira(amount: number): string {
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `₦${formatted}`;
}

export function formatNairaPdf(amount: number): string {
  const hasDecimals = Math.abs(amount % 1) > 0.001;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `NGN ${formatted}`;
}

export function formatDateShort(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: APP_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatTimeShort(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: APP_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatTodayHeading(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: APP_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
}

export function getLagosDateKey(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const wat = new Date(date.getTime() + WAT_OFFSET_MS);
  const y = wat.getUTCFullYear();
  const m = String(wat.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wat.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateGroupLabel(iso: string | Date): string {
  const targetKey = getLagosDateKey(iso);
  const todayKey = getLagosDateKey(new Date());
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getLagosDateKey(yesterday);

  if (targetKey === todayKey) return "Today";
  if (targetKey === yesterdayKey) return "Yesterday";

  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: APP_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
