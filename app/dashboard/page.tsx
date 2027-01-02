"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { PageSkeleton } from "../components/page-skeleton";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";
import { startActiveFocus } from "../components/active-focus-bar";
import { CompanionOrb } from "../components/companion-orb";

interface DashboardInsight {
  id: string;
  tone: "danger" | "warn" | "good" | "info";
  title: string;
  detail: string;
  href: string;
  actionLabel: string;
}

interface FinancePreset {
  id: string;
  label: string;
  type: string;
  category: string;
  amount: number;
  source: string;
}

interface DailyCheckIn {
  energy: number;
  mood: string;
  win: string;
  tomorrow: string;
}

const MOODS = ["Sharp", "Calm", "Fired Up", "Tired", "Stressed"] as const;
const CHECKIN_STORAGE_KEY = "selfos:checkins:v1";

function readCheckIns(): Record<string, DailyCheckIn> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(CHECKIN_STORAGE_KEY) || "{}") as Record<string, DailyCheckIn>;
  } catch {
    return {};
  }
}

function writeCheckIn(dateKey: string, entry: DailyCheckIn) {
  if (typeof window === "undefined") return;
  try {
    const all = readCheckIns();
    all[dateKey] = entry;
    localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

interface IntelligenceData {
  spendForecast: {
    projectedMonthTotal: number;
    dailyBurnRate: number;
    lastMonthTotal: number;
    deltaPct: number | null;
    daysElapsed: number;
    daysRemaining: number;
    safeDailyBudget: number | null;
    confidence: "low" | "medium" | "high";
  };
  anomalies: { date: string; amount: number; baselineMean: number; zScore: number }[];
  focusPattern: {
    primeWindow: string;
    primeWindowMinutes: number;
    primeAvgSession: number;
    bestWeekday: string;
    consistencyScore: number;
    windows: { label: string; minutes: number; pct: number }[];
  };
  habitRisks: {
    id: string;
    name: string;
    streak: number;
    completionProb: number;
    risk: "high" | "medium" | "low";
    reason: string;
  }[];
  momentumTrend: {
    direction: "accelerating" | "steady" | "slipping";
    slope: number;
    deltaPct: number;
    label: string;
  };
  correlations?: {
    id: string;
    title: string;
    detail: string;
    strength: number;
    direction: "positive" | "negative";
  }[];
  comeback?: {
    active: boolean;
    daysQuiet: number;
    message: string;
  };
  recommendedAction: { title: string; reason: string; href: string; label: string } | null;
}

interface DashboardData {
  intelligence?: IntelligenceData;
  summary?: {
    dayScore: number;
    completedTasksToday: number;
    focusTargetMinutes: number;
    habitStreakDays: number;
    breakdown: { habits: number; tasks: number; focus: number };
  };
  insights?: DashboardInsight[];
  tasks: {
    openCount: number;
    dueTodayCount: number;
    overdueCount: number;
    completedTodayCount?: number;
    topDue: { id: string; title: string; priority: string; due: string; overdue: boolean }[];
  };
  focus: {
    todayMinutes: number;
    weekMinutes: number;
    dailyTrend?: { date: string; label: string; minutes: number }[];
    recentSessions?: { id: string; title: string; durationMinutes: number; category: string; startTime: string }[];
  };
  habits: {
    total: number;
    doneToday: number;
    streakDays?: number;
    items: {
      id: string;
      name: string;
      category: string;
      doneToday: boolean;
      streak?: number;
      weekDots?: boolean[];
    }[];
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
    todayIncome?: number;
    todayExpense?: number;
    upcomingRecurring?: {
      id: string;
      name: string;
      category: string;
      amount: number;
      dueDay: number;
      daysUntil: number;
    }[];
    topCategories?: { category: string; amount: number; pct: number }[];
    presets?: FinancePreset[];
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

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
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

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  const strokeColor = clamped >= 75 ? "#34d399" : clamped >= 45 ? "#7b7bff" : "#f59e0b";

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 84 84">
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold tabular-nums leading-none">{clamped}</span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Score</span>
      </div>
    </div>
  );
}

const PRIORITY_DOT: Record<string, string> = {
  urgent: "bg-red-400",
  high: "bg-amber-400",
  medium: "bg-[#7b7bff]",
  low: "bg-zinc-500",
};

const INSIGHT_STYLE: Record<DashboardInsight["tone"], string> = {
  danger: "border-red-500/30 bg-red-500/10 text-red-200",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-200",
  good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  info: "border-border bg-secondary/40 text-foreground",
};

export default function Dashboard() {
  const cached = readCache<DashboardData>("dashboard");
  const [data, setData] = useState<DashboardData | null>(cached ?? null);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hideFinance, setHideFinance] = useState(true);

  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<"medium" | "high" | "urgent">("medium");
  const [addingTask, setAddingTask] = useState(false);
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [busyPresetId, setBusyPresetId] = useState<string | null>(null);
  const [loggingFocus, setLoggingFocus] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [todayKey, setTodayKey] = useState("");
  const [checkIns, setCheckIns] = useState<Record<string, DailyCheckIn>>({});
  const [checkIn, setCheckIn] = useState<DailyCheckIn>({ energy: 0, mood: "", win: "", tomorrow: "" });

  function getActiveTodayKey(): string {
    return todayKey || toDateKey(new Date());
  }

  function flashToast(msg: string) {
    setStatusToast(msg);
    setTimeout(() => setStatusToast((cur) => (cur === msg ? null : cur)), 2200);
  }

  function updateCheckIn(patch: Partial<DailyCheckIn>) {
    const key = getActiveTodayKey();
    setCheckIn((prev) => {
      const next = { ...prev, ...patch };
      writeCheckIn(key, next);
      setCheckIns((all) => ({ ...all, [key]: next }));
      fetch("/api/checkins", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ date: key, ...next }),
      }).catch(() => {});
      return next;
    });
  }

  async function handleQuickFocusLog(minutes: number) {
    if (loggingFocus !== null) return;
    setLoggingFocus(minutes);
    setActionError(null);
    try {
      const res = await fetch("/api/time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: `Focus block (${minutes}m)`,
          category: "work",
          durationMinutes: minutes,
        }),
      });
      if (!res.ok) throw new Error("Could not log focus block");
      flashToast(`Logged +${minutes}m focus`);
      await load(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to log focus");
    } finally {
      setLoggingFocus(null);
    }
  }

  async function handleQuickPreset(preset: FinancePreset) {
    if (busyPresetId) return;
    setBusyPresetId(preset.id);
    setActionError(null);
    try {
      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          kind: "transaction",
          type: preset.type === "income" ? "income" : "expense",
          category: preset.category,
          amount: preset.amount,
          source: preset.source,
          description: preset.label,
        }),
      });
      if (!res.ok) throw new Error("Could not log preset");
      flashToast(`Logged ${preset.label}`);
      await load(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to log preset");
    } finally {
      setBusyPresetId(null);
    }
  }

  async function handleCopySummary() {
    if (!data) return;
    const sum = data.summary ?? { dayScore: 0, completedTasksToday: 0, habitStreakDays: 0 };
    const lines = [
      `## SelfOS Daily Summary — ${getActiveTodayKey()}`,
      `- **Day Score:** ${sum.dayScore}/100`,
      `- **Tasks:** ${sum.completedTasksToday} done · ${data.tasks.dueTodayCount} due (${data.tasks.overdueCount} overdue)`,
      `- **Focus:** ${formatMinutes(data.focus.todayMinutes)} today · ${formatMinutes(data.focus.weekMinutes)} last 7d`,
      `- **Habits:** ${data.habits.doneToday}/${data.habits.total}${sum.habitStreakDays > 0 ? ` (${sum.habitStreakDays}d streak)` : ""}`,
      ...(checkIn.mood || checkIn.energy ? [`- **Check-in:** ${checkIn.mood || "—"} · Energy ${checkIn.energy || "—"}/5`] : []),
      ...(checkIn.win.trim() ? [`- **Win:** ${checkIn.win.trim()}`] : []),
      ...(checkIn.tomorrow.trim() ? [`- **Tomorrow #1:** ${checkIn.tomorrow.trim()}`] : []),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      flashToast("Clipboard blocked");
    }
  }

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const today = toDateKey(new Date());
      const res = await fetch(`/api/dashboard?today=${today}`, { credentials: "include" });
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (!res.ok) throw new Error("Failed to load dashboard insights");
      const next: DashboardData = await res.json();
      writeCache("dashboard", next);
      setData(next);
      setError(null);
    } catch (err) {
      if (!cached) setError(err instanceof Error ? err.message : "Failed to load insights");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;
    const today = toDateKey(new Date());
    const stored = readCheckIns();
    fetch(`/api/dashboard?today=${today}`, { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          if (active) setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load dashboard insights");
        const next: DashboardData = await res.json();
        writeCache("dashboard", next);
        if (active) {
          setTodayKey(today);
          setCheckIns(stored);
          if (stored[today]) setCheckIn(stored[today]);
          setData(next);
          setError(null);
        }
      })
      .catch((err) => {
        if (active && !cached) setError(err instanceof Error ? err.message : "Failed to load insights");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onNew = () => inputRef.current?.focus();
    const onRefresh = () => {
      load(true);
    };
    window.addEventListener("selfos:new", onNew);
    window.addEventListener("selfos:refresh", onRefresh);
    return () => {
      window.removeEventListener("selfos:new", onNew);
      window.removeEventListener("selfos:refresh", onRefresh);
    };
  }, [load]);

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || addingTask) return;
    setAddingTask(true);
    setActionError(null);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title,
          priority: quickPriority,
          due: toDateKey(new Date()),
        }),
      });
      if (!res.ok) throw new Error("Could not add task");
      setQuickTitle("");
      await load(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to add task");
    } finally {
      setAddingTask(false);
    }
  }

  async function handleCompleteTask(taskId: string) {
    if (busyTaskId) return;
    setBusyTaskId(taskId);
    setActionError(null);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ completed: true }),
      });
      if (!res.ok) throw new Error("Could not complete task");
      await load(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update task");
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleToggleHabit(habitId: string) {
    if (busyHabitId) return;
    setBusyHabitId(habitId);
    setActionError(null);
    try {
      const res = await fetch(`/api/habits/${habitId}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ date: toDateKey(new Date()) }),
      });
      if (!res.ok) throw new Error("Could not toggle habit");
      await load(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update habit");
    } finally {
      setBusyHabitId(null);
    }
  }

  const fmt = (value: number) =>
    hideFinance
      ? "••••••"
      : `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  if (loading) {
    return <PageSkeleton title="Today" />;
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

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  const summary = data.summary ?? {
    dayScore: 0,
    completedTasksToday: 0,
    focusTargetMinutes: 120,
    habitStreakDays: 0,
    breakdown: { habits: 0, tasks: 0, focus: 0 },
  };
  const habitPct = data.habits.total > 0 ? Math.round((data.habits.doneToday / data.habits.total) * 100) : 0;
  const focusPct = Math.min(100, Math.round((data.focus.todayMinutes / summary.focusTargetMinutes) * 100));
  const learnPct =
    data.learning.totalBlocks > 0
      ? Math.round((data.learning.learnedBlocks / data.learning.totalBlocks) * 100)
      : 0;
  const dailyTrend = data.focus.dailyTrend ?? [];
  const maxTrendMinutes = Math.max(summary.focusTargetMinutes, ...dailyTrend.map((d) => d.minutes), 30);
  const insights = data.insights ?? [];
  const upcomingRecurring = data.finance.upcomingRecurring ?? [];
  const topCategories = data.finance.topCategories ?? [];
  const financePresets = data.finance.presets ?? [];
  const recentSessions = data.focus.recentSessions ?? [];
  const checkInHistory7 = todayKey
    ? Array.from({ length: 7 }, (_, i) => {
        const dt = new Date(`${todayKey}T00:00:00`);
        dt.setDate(dt.getDate() - (6 - i));
        const key = toDateKey(dt);
        return { key, entry: checkIns[key] };
      })
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{todayLabel}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">{getGreeting()}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopySummary}
            className="gap-1.5"
          >
            {copiedSummary ? "Copied!" : "Copy summary"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => load(true)}
            disabled={refreshing}
            className="gap-1.5"
          >
            {refreshing ? "Syncing..." : "Refresh"}
          </Button>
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
      </div>

      {/* Minimal Reactive Companion Orb */}
      <CompanionOrb
        dayScore={summary.dayScore}
        overdueCount={data.tasks.overdueCount}
        habitsRemaining={Math.max(0, data.habits.total - data.habits.doneToday)}
        habitStreakDays={summary.habitStreakDays}
        todayFocusMinutes={data.focus.todayMinutes}
        primeWindow={data.intelligence?.focusPattern.primeWindow}
        comebackActive={data.intelligence?.comeback?.active}
        comebackDays={data.intelligence?.comeback?.daysQuiet}
      />

      {/* Hero Day Score & Core Metrics */}
      <Card>
        <CardContent className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-5 sm:border-r sm:border-border sm:pr-6">
            <ScoreRing score={summary.dayScore} />
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-foreground">Day Momentum</p>
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="w-12">Habits</span>
                <span className="font-medium tabular-nums text-emerald-400">{summary.breakdown.habits}%</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="w-12">Tasks</span>
                <span className="font-medium tabular-nums text-[#7b7bff]">{summary.breakdown.tasks}%</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="w-12">Focus</span>
                <span className="font-medium tabular-nums text-amber-400">{summary.breakdown.focus}%</span>
              </div>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-4 lg:grid-cols-4">
            <Link href="/tasks" className="group space-y-1 rounded-lg p-2 transition-colors hover:bg-secondary/50">
              <p className="text-xs font-medium text-muted-foreground">Due Today</p>
              <p className="text-2xl font-bold tabular-nums">{data.tasks.dueTodayCount}</p>
              <p className={cn("text-xs", data.tasks.overdueCount > 0 ? "font-medium text-red-400" : "text-muted-foreground")}>
                {data.tasks.overdueCount > 0
                  ? `${data.tasks.overdueCount} overdue`
                  : `${summary.completedTasksToday} done today`}
              </p>
            </Link>

            <Link href="/tasks" className="group space-y-1 rounded-lg p-2 transition-colors hover:bg-secondary/50">
              <p className="text-xs font-medium text-muted-foreground">Focus Time</p>
              <p className="text-2xl font-bold tabular-nums">{formatMinutes(data.focus.todayMinutes)}</p>
              <p className="text-xs text-muted-foreground">
                {focusPct}% of 2h · {formatMinutes(data.focus.weekMinutes)} / 7d
              </p>
            </Link>

            <Link href="/habits" className="group space-y-1 rounded-lg p-2 transition-colors hover:bg-secondary/50">
              <p className="text-xs font-medium text-muted-foreground">Habits</p>
              <p className="text-2xl font-bold tabular-nums">
                {data.habits.doneToday}/{data.habits.total}
              </p>
              <p className="text-xs text-muted-foreground">
                {summary.habitStreakDays > 0 ? `${summary.habitStreakDays}d streak` : `${habitPct}% today`}
              </p>
            </Link>

            <Link href="/finance" className="group space-y-1 rounded-lg p-2 transition-colors hover:bg-secondary/50">
              <p className="text-xs font-medium text-muted-foreground">Net Worth</p>
              <p className="truncate text-2xl font-bold tabular-nums">{fmt(data.finance.netWorth)}</p>
              <p className="text-xs text-muted-foreground">Today out {fmt(data.finance.todayExpense ?? 0)}</p>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Gentle Comeback Mode (anti-guilt restart after 2+ quiet days) */}
      {data.intelligence?.comeback?.active && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-amber-200">Welcome back</p>
            <p className="text-xs text-amber-100/80">{data.intelligence.comeback.message}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handleQuickFocusLog(15)}>
              +15m focus
            </Button>
            <Button size="sm" onClick={() => inputRef.current?.focus()}>
              Pick 1 task
            </Button>
          </div>
        </div>
      )}

      {/* Smart Daily Insights */}
      {insights.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {insights.map((ins) => (
            <Link
              key={ins.id}
              href={ins.href}
              className={cn(
                "flex flex-col justify-between gap-2 rounded-xl border p-3.5 transition-opacity hover:opacity-90",
                INSIGHT_STYLE[ins.tone]
              )}
            >
              <div>
                <p className="text-xs font-semibold">{ins.title}</p>
                <p className="mt-0.5 text-[11px] opacity-80">{ins.detail}</p>
              </div>
              <span className="text-[11px] font-medium underline-offset-2 hover:underline">
                {ins.actionLabel} →
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* SelfOS Statistical Intelligence (pure TS on Vercel, zero GPU/AI) */}
      {data.intelligence && (
        <Card className="border-[#7b7bff]/25">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <span>Smart Forecast & Signals</span>
                <span className="rounded-full bg-[#7b7bff]/15 px-2 py-0.5 text-[10px] font-medium text-[#a5a5ff]">
                  Statistical Engine
                </span>
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {data.intelligence.momentumTrend.label}
                {data.intelligence.momentumTrend.deltaPct !== 0
                  ? ` (${data.intelligence.momentumTrend.deltaPct > 0 ? "+" : ""}${data.intelligence.momentumTrend.deltaPct}% vs prior 7d)`
                  : ""}
              </p>
            </div>
            {data.intelligence.recommendedAction && (
              <Link href={data.intelligence.recommendedAction.href}>
                <Button size="sm" variant="outline" className="border-[#7b7bff]/40 text-xs">
                  {data.intelligence.recommendedAction.label}: {data.intelligence.recommendedAction.title} →
                </Button>
              </Link>
            )}
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {/* Spend Forecast + Anomalies */}
            <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Spend Forecast
                </span>
                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {data.intelligence.spendForecast.confidence} conf
                </span>
              </div>
              <p className="text-xl font-bold tabular-nums">
                {fmt(data.intelligence.spendForecast.projectedMonthTotal)}
              </p>
              <p className="text-xs text-muted-foreground">
                Burn {fmt(data.intelligence.spendForecast.dailyBurnRate)}/day
                {data.intelligence.spendForecast.deltaPct !== null && (
                  <span
                    className={cn(
                      "ml-1.5 font-medium",
                      data.intelligence.spendForecast.deltaPct > 10 ? "text-red-400" : "text-emerald-400"
                    )}
                  >
                    ({data.intelligence.spendForecast.deltaPct > 0 ? "+" : ""}
                    {data.intelligence.spendForecast.deltaPct}% vs last mo)
                  </span>
                )}
              </p>
              {data.intelligence.spendForecast.safeDailyBudget !== null && (
                <p className="text-xs text-emerald-400/90">
                  Safe budget: {fmt(data.intelligence.spendForecast.safeDailyBudget)}/day ({data.intelligence.spendForecast.daysRemaining}d left)
                </p>
              )}
              {data.intelligence.anomalies.length > 0 && (
                <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300">
                  Spike detected ({data.intelligence.anomalies[0].zScore}σ) on {data.intelligence.anomalies[0].date}
                </p>
              )}
            </div>

            {/* Focus Prime Window */}
            <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Prime Focus
                </span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {data.intelligence.focusPattern.consistencyScore}% consistent
                </span>
              </div>
              <p className="text-xl font-bold">{data.intelligence.focusPattern.primeWindow}</p>
              <p className="text-xs text-muted-foreground">
                Best day: {data.intelligence.focusPattern.bestWeekday}
                {data.intelligence.focusPattern.primeAvgSession > 0
                  ? ` · avg ${data.intelligence.focusPattern.primeAvgSession}m`
                  : ""}
              </p>
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {data.intelligence.focusPattern.windows.map((w) => (
                  <div key={w.label} className="space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-[#7b7bff]" style={{ width: `${w.pct}%` }} />
                    </div>
                    <p className="truncate text-[10px] text-muted-foreground">{w.label.slice(0, 3)}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Habit Churn / Streak Risk */}
            <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Habit Predictions
              </span>
              {data.intelligence.habitRisks.length === 0 ? (
                <p className="pt-2 text-xs text-emerald-400">All habits completed or on solid track today.</p>
              ) : (
                <div className="space-y-2 pt-0.5">
                  {data.intelligence.habitRisks.slice(0, 3).map((hr) => (
                    <div key={hr.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium">{hr.name}</span>
                        <span
                          className={cn(
                            "shrink-0 tabular-nums text-[11px] font-medium",
                            hr.risk === "high"
                              ? "text-red-400"
                              : hr.risk === "medium"
                                ? "text-amber-400"
                                : "text-emerald-400"
                          )}
                        >
                          {hr.completionProb}%
                        </span>
                      </div>
                      <p className="truncate text-[10.5px] text-muted-foreground">{hr.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {data.intelligence.correlations && data.intelligence.correlations.length > 0 && (
              <div className="md:col-span-3 flex flex-wrap gap-2 border-t border-border pt-3">
                {data.intelligence.correlations.map((c) => (
                  <div
                    key={c.id}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs",
                      c.direction === "positive"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                    )}
                  >
                    <span className="font-semibold">{c.title}:</span> {c.detail}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quick Capture */}
      <form onSubmit={handleQuickAdd} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          ref={inputRef}
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Quick capture a task for today… (press N anytime)"
          className="flex-1"
          disabled={addingTask}
        />
        <div className="flex items-center gap-2">
          <select
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as "medium" | "high" | "urgent")}
            aria-label="Priority"
            className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
          >
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <Button type="submit" size="sm" disabled={addingTask || !quickTitle.trim()}>
            {addingTask ? "Adding..." : "Add task"}
          </Button>
        </div>
      </form>

      {actionError && <p className="text-xs text-red-400">{actionError}</p>}
      {statusToast && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
          {statusToast}
        </p>
      )}

      {/* Primary Action Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Interactive Tasks Due */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Focus Today</CardTitle>
            <Link href="/tasks" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              {data.tasks.openCount} open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.tasks.topDue.length === 0 ? (
              <p className="text-sm text-muted-foreground">Clear schedule — nothing due today.</p>
            ) : (
              data.tasks.topDue.map((t) => (
                <div key={t.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(t.id)}
                    disabled={busyTaskId === t.id}
                    aria-label={`Complete ${t.title}`}
                    className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-muted-foreground/50 transition-colors hover:border-emerald-400 hover:bg-emerald-400/15"
                  >
                    {busyTaskId === t.id && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />}
                  </button>
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", PRIORITY_DOT[t.priority] ?? "bg-zinc-500")} />
                  <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                  <button
                    type="button"
                    onClick={() => startActiveFocus(t.title, t.id)}
                    title={`Focus now on ${t.title}`}
                    className="shrink-0 cursor-pointer rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:border-[#7b7bff]/60 hover:text-foreground"
                  >
                    ▶ Focus
                  </button>
                  <span className={cn("shrink-0 text-xs", t.overdue ? "font-medium text-red-400" : "text-muted-foreground")}>
                    {t.overdue ? "Overdue" : t.due || t.priority}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Interactive Habits with 7-day strip & streaks */}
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
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleToggleHabit(h.id)}
                  disabled={busyHabitId === h.id}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-left transition-colors hover:bg-secondary/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition-colors",
                        h.doneToday
                          ? "border-emerald-400 bg-emerald-400/20 text-emerald-300"
                          : "border-muted-foreground/50 text-transparent"
                      )}
                    >
                      ✓
                    </span>
                    <span className={cn("truncate text-sm", h.doneToday ? "text-muted-foreground line-through" : undefined)}>
                      {h.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    {h.weekDots && (
                      <div className="hidden items-center gap-1 sm:flex" aria-hidden>
                        {h.weekDots.map((done, i) => (
                          <span
                            key={i}
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              done ? "bg-emerald-400" : "bg-secondary"
                            )}
                          />
                        ))}
                      </div>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                        h.doneToday ? "bg-emerald-400/15 text-emerald-300" : "bg-secondary text-muted-foreground"
                      )}
                    >
                      {(h.streak ?? 0) > 0 ? `${h.streak}d` : h.doneToday ? "Done" : "Pending"}
                    </span>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* 7-Day Focus Trend + Recent Sessions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Focus Trend (7 days)</CardTitle>
            <Link href="/tasks" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              {formatMinutes(data.focus.weekMinutes)} total →
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {dailyTrend.length > 0 && (
              <div className="flex h-32 items-end justify-between gap-2 pt-2">
                {dailyTrend.map((d) => {
                  const pct = Math.max(d.minutes > 0 ? 6 : 2, Math.round((d.minutes / maxTrendMinutes) * 100));
                  const isToday = d.label === "Today";
                  return (
                    <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="text-[10px] tabular-nums text-muted-foreground">
                        {d.minutes > 0 ? `${d.minutes}m` : ""}
                      </span>
                      <div className="flex h-20 w-full items-end">
                        <div
                          className={cn(
                            "w-full rounded-t-md transition-all",
                            isToday ? "bg-[#7b7bff]" : d.minutes > 0 ? "bg-emerald-400/70" : "bg-secondary"
                          )}
                          style={{ height: `${pct}%` }}
                          title={`${d.label}: ${formatMinutes(d.minutes)}`}
                        />
                      </div>
                      <span className={cn("text-[10px]", isToday ? "font-semibold text-foreground" : "text-muted-foreground")}>
                        {isToday ? "Today" : d.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
              <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Quick log</span>
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleQuickFocusLog(m)}
                  disabled={loggingFocus !== null}
                  className="cursor-pointer rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs font-medium tabular-nums transition-colors hover:border-[#7b7bff]/60 hover:bg-[#7b7bff]/15 disabled:opacity-50"
                >
                  {loggingFocus === m ? "..." : `+${m}m`}
                </button>
              ))}
            </div>

            {recentSessions.length > 0 && (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Recent Sessions</p>
                {recentSessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-foreground/90">{s.title}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatMinutes(s.durationMinutes)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Money Radar: Upcoming Bills + Top Categories */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Money Pulse</CardTitle>
            <Link href="/finance" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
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

            {topCategories.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Top Spend Categories</p>
                {topCategories.map((c) => (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate">{c.category}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {fmt(c.amount)} ({c.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-red-400/80" style={{ width: `${c.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {financePresets.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">1-Tap Quick Log</p>
                <div className="flex flex-wrap gap-1.5">
                  {financePresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleQuickPreset(p)}
                      disabled={busyPresetId !== null}
                      className="cursor-pointer rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs transition-colors hover:border-emerald-400/50 hover:bg-emerald-400/10 disabled:opacity-50"
                    >
                      <span className="font-medium">{p.label}</span>
                      <span className="ml-1.5 tabular-nums text-muted-foreground">
                        {hideFinance ? "••" : `₹${p.amount}`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {upcomingRecurring.length > 0 && (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Bills Due Next 7 Days</p>
                {upcomingRecurring.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0 tabular-nums text-amber-300">
                      {fmt(r.amount)} · {r.daysUntil === 0 ? "today" : r.daysUntil === 1 ? "tomorrow" : `in ${r.daysUntil}d`}
                    </span>
                  </div>
                ))}
              </div>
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

        {/* Learning Mastery */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Learning Mastery</CardTitle>
            <Link href="/learning" className="text-xs font-medium text-muted-foreground hover:text-foreground">
              Open →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Concept mastery</span>
                <span className="text-xs text-muted-foreground">
                  {data.learning.learnedBlocks} / {data.learning.totalBlocks} blocks ({data.learning.topics} topics)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-[#7b7bff] transition-all" style={{ width: `${learnPct}%` }} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {data.learning.inProgressBlocks > 0
                ? `${data.learning.inProgressBlocks} concepts currently in progress.`
                : "All caught up — pick a new concept to explore."}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Daily Check-In & Wind-Down */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Daily Check-In</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">Saved privately on this device · zero friction</p>
          </div>
          <div className="flex items-center gap-1" title="7-day energy trend">
            {checkInHistory7.map(({ key, entry }) => {
              const e = entry?.energy ?? 0;
              return (
                <span
                  key={key}
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    e >= 4 ? "bg-emerald-400" : e === 3 ? "bg-[#7b7bff]" : e > 0 ? "bg-amber-400" : "bg-secondary"
                  )}
                  title={`${key}: ${e > 0 ? `Energy ${e}/5` : "No check-in"}`}
                />
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-muted-foreground">Energy</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateCheckIn({ energy: n })}
                  className={cn(
                    "h-7 w-7 cursor-pointer rounded-md border text-xs font-semibold tabular-nums transition-colors",
                    checkIn.energy === n
                      ? "border-[#7b7bff] bg-[#7b7bff]/20 text-foreground"
                      : "border-border bg-secondary/30 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-muted-foreground">Mood</span>
              {MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateCheckIn({ mood: checkIn.mood === m ? "" : m })}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                    checkIn.mood === m
                      ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-300"
                      : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              value={checkIn.win}
              onChange={(e) => updateCheckIn({ win: e.target.value })}
              placeholder="Today's #1 win or gratitude…"
            />
            <Input
              value={checkIn.tomorrow}
              onChange={(e) => updateCheckIn({ tomorrow: e.target.value })}
              placeholder="Tomorrow's #1 priority…"
            />
          </div>

          <div className="flex flex-wrap gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
            <span className={summary.completedTasksToday > 0 ? "text-emerald-400" : undefined}>
              {summary.completedTasksToday > 0 ? "✓" : "○"} Tasks progressed
            </span>
            <span className={data.habits.doneToday > 0 ? "text-emerald-400" : undefined}>
              {data.habits.doneToday > 0 ? "✓" : "○"} Habits checked
            </span>
            <span className={data.focus.todayMinutes >= 25 ? "text-emerald-400" : undefined}>
              {data.focus.todayMinutes >= 25 ? "✓" : "○"} Focus logged
            </span>
            <span className={checkIn.win.trim() || checkIn.energy > 0 ? "text-emerald-400" : undefined}>
              {checkIn.win.trim() || checkIn.energy > 0 ? "✓" : "○"} Daily check-in
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
