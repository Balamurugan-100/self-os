"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { cn } from "@/lib/utils";

interface ReviewData {
  range: { start: string; end: string };
  focus: { thisWeek: number; prevWeek: number; deltaPct: number | null };
  tasks: {
    completedThisWeek: number;
    completedPrevWeek: number;
    deltaPct: number | null;
    overdueCount: number;
    overdue: { id: string; title: string; priority: string; due: string }[];
  };
  habits: {
    total: number;
    hitsThisWeek: number;
    rateThisWeek: number;
    ratePrevWeek: number;
    deltaPts: number;
  };
  finance: {
    expenseThisWeek: number;
    expensePrevWeek: number;
    expenseDeltaPct: number | null;
    incomeThisWeek: number;
    topCategories: { category: string; amount: number; pct: number }[];
  };
  checkIns: { date: string; energy: number; mood: string; win: string }[];
}

function toDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function deltaBadge(delta: number | null, suffix = "%", invert = false) {
  if (delta === null || delta === 0) return null;
  const good = invert ? delta < 0 : delta > 0;
  return (
    <span className={cn("text-xs font-medium tabular-nums", good ? "text-emerald-400" : "text-amber-400")}>
      {delta > 0 ? "+" : ""}
      {delta}
      {suffix} vs last wk
    </span>
  );
}

export default function WeeklyReviewPage() {
  const [data, setData] = useState<ReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [hideFinance, setHideFinance] = useState(true);
  const [carrying, setCarrying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/review?today=${toDateKey(new Date())}`, { credentials: "include" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/review?today=${toDateKey(new Date())}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((next) => {
        if (active && next) setData(next);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onRefresh = () => {
      load();
    };
    window.addEventListener("selfos:refresh", onRefresh);
    return () => window.removeEventListener("selfos:refresh", onRefresh);
  }, [load]);

  async function handleCarryForward() {
    if (carrying) return;
    setCarrying(true);
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ today: toDateKey(new Date()) }),
      });
      if (res.ok) {
        const json = await res.json();
        setNotice(`Carried forward ${json.carriedForward ?? 0} overdue tasks to today.`);
        await load();
      }
    } finally {
      setCarrying(false);
    }
  }

  const fmt = (v: number) =>
    hideFinance ? "••••••" : `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  if (loading) return <PageSkeleton title="Weekly Review" />;
  if (!data) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-xl font-bold">Weekly Review</h1>
          <p className="text-sm text-muted-foreground">Sign in to view your weekly review.</p>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {data.range.start} → {data.range.end}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">Weekly Review</h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => setHideFinance((v) => !v)}>
          {hideFinance ? "Show ₹" : "Hide ₹"}
        </Button>
      </div>

      {notice && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {notice}
        </p>
      )}

      {/* Top 4 Week-over-Week KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Focus Time</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold tabular-nums">{formatMinutes(data.focus.thisWeek)}</p>
            {deltaBadge(data.focus.deltaPct)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Tasks Completed</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold tabular-nums">{data.tasks.completedThisWeek}</p>
            {deltaBadge(data.tasks.deltaPct)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Habit Hit Rate</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold tabular-nums">{data.habits.rateThisWeek}%</p>
            {deltaBadge(data.habits.deltaPts, " pts")}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Weekly Spend</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <p className="text-2xl font-bold tabular-nums">{fmt(data.finance.expenseThisWeek)}</p>
            {deltaBadge(data.finance.expenseDeltaPct, "%", true)}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Carry Forward Overdue Tasks */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Unfinished / Overdue ({data.tasks.overdueCount})</CardTitle>
            {data.tasks.overdueCount > 0 && (
              <Button size="sm" onClick={handleCarryForward} disabled={carrying}>
                {carrying ? "Moving..." : "Carry all to Today"}
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {data.tasks.overdue.length === 0 ? (
              <p className="text-sm text-emerald-400">Inbox zero — no overdue tasks left this week!</p>
            ) : (
              data.tasks.overdue.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <span className="truncate">{t.title}</span>
                  <span className="shrink-0 text-xs text-red-400">{t.due}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Top Weekly Spend Categories */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Top Spend Categories</CardTitle>
            <Link href="/finance" className="text-xs text-muted-foreground hover:text-foreground">
              Money →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.finance.topCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">No expenses logged this week.</p>
            ) : (
              data.finance.topCategories.map((c) => (
                <div key={c.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span>{c.category}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {fmt(c.amount)} ({c.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-red-400/80" style={{ width: `${c.pct}%` }} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Synced Weekly Check-Ins */}
      {data.checkIns.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Week&apos;s Wins & Energy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.checkIns.map((c) => (
              <div key={c.date} className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {c.date} {c.mood ? `· ${c.mood}` : ""}
                  </p>
                  {c.win && <p className="mt-0.5 text-muted-foreground">{c.win}</p>}
                </div>
                {c.energy > 0 && (
                  <span className="shrink-0 rounded bg-secondary px-2 py-0.5 font-mono text-emerald-400">
                    {c.energy}/5
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
