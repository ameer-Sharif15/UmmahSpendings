import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IExpense extends Document {
  name: string;
  amount: number;
  date: Date;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExpenseDTO {
  _id: string;
  name: string;
  amount: number;
  date: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseTotals {
  today: number;
  todayCount: number;
  week: number;
  weekCount: number;
  month: number;
  monthCount: number;
  all: number;
  allCount: number;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    name: {
      type: String,
      required: [true, "Expense name is required"],
      trim: true,
      maxlength: [160, "Name cannot exceed 160 characters"],
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0.01, "Amount must be greater than zero"],
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: [500, "Note cannot exceed 500 characters"],
    },
  },
  {
    timestamps: true,
  }
);

ExpenseSchema.index({ date: -1, createdAt: -1 });

export const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>("Expense", ExpenseSchema);
