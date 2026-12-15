"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  GraduationCap,
  History,
  LogOut,
  PlusCircle,
  Loader2,
} from "lucide-react";
import { clearExpenseCache } from "@/lib/expenseCache";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      clearExpenseCache();
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const isToday = pathname === "/";
  const isHistory = pathname === "/history";

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f8f6] pb-24 sm:pb-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-emerald-900 text-white shadow-sm">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-amber-300" />
            </div>
            <div className="leading-tight truncate">
              <div className="font-bold text-sm sm:text-base tracking-tight truncate">
                UMMAH CBT Spendings
              </div>
              <div className="text-[11px] text-emerald-200 truncate">
                Ummah University
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden sm:flex items-center gap-1">
            <Link
              href="/"
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                isToday
                  ? "bg-white/15 text-white"
                  : "text-emerald-100 hover:bg-white/10"
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              Today
            </Link>
            <Link
              href="/history"
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${
                isHistory
                  ? "bg-white/15 text-white"
                  : "text-emerald-100 hover:bg-white/10"
              }`}
            >
              <History className="w-4 h-4" />
              History & PDF
            </Link>
          </nav>

          {/* Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:bg-white/25 text-xs sm:text-sm font-medium text-emerald-50 transition-colors cursor-pointer disabled:opacity-60"
            title="Sign out"
          >
            {loggingOut ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 sm:pt-6">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-2 h-16 max-w-2xl mx-auto">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
              isToday
                ? "text-emerald-800"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                isToday ? "bg-emerald-100" : ""
              }`}
            >
              <PlusCircle className="w-5 h-5" />
            </div>
            <span>Today</span>
          </Link>

          <Link
            href="/history"
            className={`flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
              isHistory
                ? "text-emerald-800"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <div
              className={`px-4 py-1 rounded-full transition-colors ${
                isHistory ? "bg-emerald-100" : ""
              }`}
            >
              <History className="w-5 h-5" />
            </div>
            <span>History & PDF</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
