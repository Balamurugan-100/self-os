"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

interface DashboardData {
  tasks: {
    openCount: number;
    dueTodayCount: number;
    overdueCount: number;
    topDue: { id: string; title: string; priority: string; due: string; overdue: boolean }[];
  };
  focus: {
    todayMinutes: number;
    weekMinutes: number;
  };
  habits: {
    total: number;
    doneToday: number;
    items: { id: string; name: string; category: string; doneToday: boolean }[];
  };
  goals: {
    total: number;
    achieved: number;
    now: { id: string; title: string; target: number; current: number; unit: string }[];
  };
  learning: {
    topics: number;
    totalBlocks: number;
    learnedBlocks: number;
    inProgressBlocks: number;
  };
  finance: {
    totalAssets: number;
    cardsDue: number;
    netWorth: number;
    monthlyRecurring: number;
    monthIncome: number;
    monthExpense: number;
  };
}

function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatMinutes(total: number): string {
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  if (hidden) {
    return (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="m1 1 22 22" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function Dashboard() {
  const cached = readCache<DashboardData>("dashboard");
  const [data, setData] = useState<DashboardData | null>(cached ?? null);
  const [loading, setLoading] = useState(!cached);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hideFinance, setHideFinance] = useState(true);

  useEffect(() => {
    const today = toDateKey(new Date());
    fetch(`/api/dashboard?today=${today}`, { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load dashboard insights");
        const next: DashboardData = await res.json();
        writeCache("dashboard", next);
        setData(next);
      })
      .catch((err) => {
        if (!cached) setError(err instanceof Error ? err.message : "Failed to load insights");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fmt = (value: number) =>
    hideFinance
      ? "••••••"
      : `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  if (loading) {
    return <PageSkeleton title="Insights" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-xl font-bold tracking-tight">Welcome to SelfOS</h1>
          <p className="text-sm text-muted-foreground">
            Sign in to view your daily insights across tasks, focus time, habits, goals, learning, and finance.
          </p>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return <p className="text-sm text-red-400">{error || "Could not load insights."}</p>;
  }

  const habitPct = data.habits.total > 0 ? Math.round((data.habits.doneToday / data.habits.total) * 100) : 0;
  const learnPct =
    data.learning.totalBlocks > 0
      ? Math.round((data.learning.learnedBlocks / data.learning.totalBlocks) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Insights</h1>
          <p className="text-sm text-muted-foreground">Your live snapshot across everything you track.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setHideFinance((v) => !v)}
          aria-label={hideFinance ? "Show finance amounts" : "Hide finance amounts"}
          className="shrink-0 gap-2"
        >
          <EyeIcon hidden={hideFinance} />
          <span className="hidden sm:inline">{hideFinance ? "Show ₹" : "Hide ₹"}</span>
        </Button>
      </div>

      {/* Top 4 Insight Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/tasks" className="group block">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Tasks Due Today</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{data.tasks.dueTodayCount}</p>
              <p className={cn("mt-1 text-xs", data.tasks.overdueCount > 0 ? "font-medium text-red-400" : "text-muted-foreground")}>
                {data.tasks.overdueCount > 0 ? `${data.tasks.overdueCount} overdue · ` : ""}
                {data.tasks.openCount} open total
              </p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/tasks" className="group block">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Focus Time</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{formatMinutes(data.focus.todayMinutes)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatMinutes(data.focus.weekMinutes)} last 7 days</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/habits" className="group block">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Habits Today</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <p className="text-2xl font-bold">
                {data.habits.doneToday} / {data.habits.total}
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${habitPct}%` }} />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/finance" className="group block">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Net Worth</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{fmt(data.finance.netWorth)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Recurring {fmt(data.finance.monthlyRecurring)}/mo</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Detailed Insights Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Tasks Due */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Focus Today</CardTitle>
            <Link href="/tasks" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.tasks.topDue.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tasks due today.</p>
            ) : (
              data.tasks.topDue.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                  <span className="truncate text-sm">{t.title}</span>
                  <span className={cn("shrink-0 text-xs", t.overdue ? "font-medium text-red-400" : "text-muted-foreground")}>
                    {t.overdue ? "Overdue" : t.due || t.priority}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Today's Habits */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Habits Snapshot</CardTitle>
            <Link href="/habits" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.habits.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No habits added yet.</p>
            ) : (
              data.habits.items.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                  <span className={cn("truncate text-sm", h.doneToday ? "text-muted-foreground line-through" : undefined)}>
                    {h.name}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                      h.doneToday ? "bg-emerald-400/15 text-emerald-300" : "bg-secondary text-muted-foreground"
                    )}
                  >
                    {h.doneToday ? "Done" : "Pending"}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Now Goals */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Now Goals</CardTitle>
            <Link href="/goals" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              {data.goals.achieved}/{data.goals.total} done →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.goals.now.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active &ldquo;Now&rdquo; goals yet.</p>
            ) : (
              data.goals.now.map((g) => {
                const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
                return (
                  <div key={g.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium">{g.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {g.current} / {g.target}{g.unit ? ` ${g.unit}` : ""}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Learning & Finance Summary */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Learning & Monthly Spend</CardTitle>
            <Link href="/learning" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Concept mastery</span>
                <span className="text-xs text-muted-foreground">
                  {data.learning.learnedBlocks} / {data.learning.totalBlocks} blocks ({data.learning.topics} topics)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-[#7b7bff] transition-all" style={{ width: `${learnPct}%` }} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Month Income</p>
                <p className="font-semibold tabular-nums text-emerald-400">{fmt(data.finance.monthIncome)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Month Expenses</p>
                <p className="font-semibold tabular-nums text-red-400">{fmt(data.finance.monthExpense)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Assets</p>
                <p className="font-semibold tabular-nums">{fmt(data.finance.totalAssets)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Cards Due</p>
                <p className="font-semibold tabular-nums text-amber-400">{fmt(data.finance.cardsDue)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
