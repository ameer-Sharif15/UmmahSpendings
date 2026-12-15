import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/lib/mongodb";
import { Expense, type ExpenseDTO, type ExpenseTotals } from "@/models/Expense";
import { getServerSession } from "@/lib/session";
import {
  computeExpenseTotals,
  getLagosPeriodBounds,
  type HistoryPeriod,
} from "@/lib/format";

export const dynamic = "force-dynamic";

const createExpenseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Expense name is required")
    .max(160, "Expense name is too long"),
  amount: z.coerce
    .number()
    .refine((val) => Number.isFinite(val) && val > 0, {
      message: "Amount must be greater than 0",
    }),
  note: z
    .string()
    .trim()
    .max(500, "Note cannot exceed 500 characters")
    .optional()
    .default(""),
});

function serializeExpense(doc: {
  _id: { toString(): string };
  name: string;
  amount: number;
  date: Date;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}): ExpenseDTO {
  return {
    _id: doc._id.toString(),
    name: doc.name,
    amount: doc.amount,
    date: doc.date.toISOString(),
    note: doc.note ?? "",
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const rawPeriod = searchParams.get("period") || "all";
    const period: HistoryPeriod =
      rawPeriod === "today" ||
      rawPeriod === "week" ||
      rawPeriod === "month" ||
      rawPeriod === "all"
        ? rawPeriod
        : "all";
    const query = (searchParams.get("q") || "").trim();

    const { todayStart, todayEnd, weekStart, monthStart } =
      getLagosPeriodBounds();

    const projection = "name amount date note createdAt updatedAt";

    // Fast path: when fetching all expenses without a search filter, run a single
    // lean query and compute totals in memory instead of running a second aggregation.
    if (period === "all" && !query) {
      const docs = await Expense.find({})
        .select(projection)
        .sort({ date: -1, createdAt: -1 })
        .lean();

      const totals: ExpenseTotals = computeExpenseTotals(docs);
      const expenses = docs.map((doc) => serializeExpense(doc));
      return NextResponse.json({ expenses, totals });
    }

    const filter: Record<string, unknown> = {};
    if (period === "today") {
      filter.date = { $gte: todayStart, $lte: todayEnd };
    } else if (period === "week") {
      filter.date = { $gte: weekStart };
    } else if (period === "month") {
      filter.date = { $gte: monthStart };
    }

    if (query) {
      const regex = new RegExp(escapeRegex(query), "i");
      filter.$or = [{ name: regex }, { note: regex }];
    }

    const [docs, aggResult] = await Promise.all([
      Expense.find(filter)
        .select(projection)
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Expense.aggregate([
        {
          $group: {
            _id: null,
            all: { $sum: "$amount" },
            allCount: { $sum: 1 },
            today: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ["$date", todayStart] },
                      { $lte: ["$date", todayEnd] },
                    ],
                  },
                  "$amount",
                  0,
                ],
              },
            },
            todayCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ["$date", todayStart] },
                      { $lte: ["$date", todayEnd] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            week: {
              $sum: {
                $cond: [{ $gte: ["$date", weekStart] }, "$amount", 0],
              },
            },
            weekCount: {
              $sum: {
                $cond: [{ $gte: ["$date", weekStart] }, 1, 0],
              },
            },
            month: {
              $sum: {
                $cond: [{ $gte: ["$date", monthStart] }, "$amount", 0],
              },
            },
            monthCount: {
              $sum: {
                $cond: [{ $gte: ["$date", monthStart] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const summary = aggResult[0];
    const totals: ExpenseTotals = {
      today: summary?.today ?? 0,
      todayCount: summary?.todayCount ?? 0,
      week: summary?.week ?? 0,
      weekCount: summary?.weekCount ?? 0,
      month: summary?.month ?? 0,
      monthCount: summary?.monthCount ?? 0,
      all: summary?.all ?? 0,
      allCount: summary?.allCount ?? 0,
    };

    const expenses = docs.map((doc) => serializeExpense(doc));

    return NextResponse.json({ expenses, totals });
  } catch (error) {
    console.error("GET /api/expenses error:", error);
    const message =
      error instanceof Error && error.message.includes("MONGODB_URI")
        ? error.message
        : "Failed to load expenses. Check your database connection.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid expense input" },
        { status: 400 }
      );
    }

    await connectToDatabase();

    // Automatically stamp the current date/time when submitted
    const created = await Expense.create({
      name: parsed.data.name,
      amount: Math.round(parsed.data.amount * 100) / 100,
      note: parsed.data.note,
      date: new Date(),
    });

    return NextResponse.json(
      { expense: serializeExpense(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/expenses error:", error);
    const message =
      error instanceof Error && error.message.includes("MONGODB_URI")
        ? error.message
        : "Failed to save expense. Check your database connection.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
