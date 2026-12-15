import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ExpenseDTO } from "@/models/Expense";
import {
  formatDateShort,
  formatNairaPdf,
  formatTimeShort,
  getLagosDateKey,
  type HistoryPeriod,
} from "@/lib/format";

const PERIOD_LABELS: Record<HistoryPeriod, string> = {
  today: "Today",
  week: "This Week",
  month: "This Month",
  all: "All Time",
};

export function generateExpensesPdfReport(options: {
  expenses: ExpenseDTO[];
  period: HistoryPeriod;
  searchQuery?: string;
}) {
  const { expenses, period, searchQuery } = options;
  const periodLabel = PERIOD_LABELS[period];
  const generatedAt = new Date();
  const totalSpent = expenses.reduce((sum, item) => sum + item.amount, 0);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Branded Emerald Header Banner
  doc.setFillColor(6, 95, 70); // emerald-800
  doc.rect(0, 0, pageWidth, 88, "F");

  // Gold accent strip
  doc.setFillColor(217, 119, 6); // amber-600
  doc.rect(0, 88, pageWidth, 4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("UMMAH CBT SPENDINGS — EXPENSE REPORT", 40, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("UMMAH CBT Spendings  |  https://ummahuniversity.edu.ng", 40, 58);
  doc.text(
    `Generated: ${formatDateShort(generatedAt)} at ${formatTimeShort(generatedAt)} (WAT)`,
    40,
    74
  );

  // Summary Box
  doc.setFillColor(240, 253, 244); // emerald-50
  doc.setDrawColor(167, 243, 208); // emerald-200
  doc.roundedRect(40, 108, pageWidth - 80, 62, 6, 6, "FD");

  doc.setTextColor(6, 78, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("REPORT PERIOD", 56, 128);
  doc.text("TOTAL ITEMS", 230, 128);
  doc.text("TOTAL SPENT", 380, 128);

  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(periodLabel, 56, 150);
  doc.text(String(expenses.length), 230, 150);

  doc.setTextColor(6, 95, 70);
  doc.text(formatNairaPdf(totalSpent), 380, 150);

  let startY = 188;
  if (searchQuery && searchQuery.trim()) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(75, 85, 99);
    doc.text(`Filtered by search: "${searchQuery.trim()}"`, 40, 184);
    startY = 198;
  }

  const rows = expenses.map((item, idx) => [
    String(idx + 1),
    `${formatDateShort(item.date)}\n${formatTimeShort(item.date)}`,
    item.name,
    item.note || "—",
    formatNairaPdf(item.amount),
  ]);

  autoTable(doc, {
    startY,
    head: [["#", "Date & Time", "Expense Name", "Note", "Amount"]],
    body:
      rows.length > 0
        ? rows
        : [["—", "—", "No expenses recorded for this period", "—", "NGN 0"]],
    foot: [
      [
        "",
        "",
        "",
        `GRAND TOTAL (${expenses.length} item${expenses.length === 1 ? "" : "s"})`,
        formatNairaPdf(totalSpent),
      ],
    ],
    theme: "grid",
    margin: { left: 40, right: 40, bottom: 45 },
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9.5,
      cellPadding: 8,
    },
    bodyStyles: {
      fontSize: 9,
      textColor: [31, 41, 55],
      cellPadding: 7,
      valign: "middle",
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 78, 59],
      fontStyle: "bold",
      fontSize: 10,
      cellPadding: 8,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    columnStyles: {
      0: { cellWidth: 28, halign: "center" },
      1: { cellWidth: 96 },
      2: { cellWidth: 145, fontStyle: "bold" },
      3: { cellWidth: "auto" },
      4: { cellWidth: 96, halign: "right", fontStyle: "bold" },
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text(
        `UMMAH CBT Spendings • Ummah University of Nigeria`,
        40,
        pageHeight - 20
      );
      doc.text(
        `Page ${doc.getCurrentPageInfo().pageNumber} of ${pageCount}`,
        pageWidth - 40,
        pageHeight - 20,
        { align: "right" }
      );
    },
  });

  const dateSlug = getLagosDateKey(generatedAt);
  const periodSlug =
    period === "today"
      ? "today"
      : period === "all"
        ? "all-time"
        : `this-${period}`;
  doc.save(`ummah-cbt-spendings-${periodSlug}-${dateSlug}.pdf`);
}
