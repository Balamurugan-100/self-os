"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { useConfirm } from "../components/confirm-dialog";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

type HabitCategory = "Health" | "Fitness" | "Mindfulness" | "Productivity" | "Learning" | "Personal" | "Other";
type HabitFrequency = "daily" | "per_week" | "per_month" | "every_n_days";
type HabitsView = "list" | "calendar";

interface HabitItem {
  id: string;
  name: string;
  category: HabitCategory;
  frequency: HabitFrequency;
  goalCount: number; // e.g., 3 for "3 days/week", 10 for "10 days/month", 2 for "every 2 days"
  target: string; // optional note e.g. "30 min", "2 L"
  completedDates: string[]; // YYYY-MM-DD
}

const CATEGORIES: HabitCategory[] = [
  "Health",
  "Fitness",
  "Mindfulness",
  "Productivity",
  "Learning",
  "Personal",
  "Other",
];

const CATEGORY_COLORS: Record<HabitCategory, string> = {
  Health: "bg-teal-400/15 text-teal-300",
  Fitness: "bg-emerald-400/15 text-emerald-300",
  Mindfulness: "bg-indigo-400/15 text-indigo-300",
  Productivity: "bg-[#7b7bff]/15 text-[#a5a5ff]",
  Learning: "bg-amber-400/15 text-amber-300",
  Personal: "bg-purple-400/15 text-purple-300",
  Other: "bg-white/[0.06] text-zinc-400",
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function getWeekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d;
}

function getLast7Days(todayKey: string): { key: string; label: string }[] {
  const base = parseDateKey(todayKey);
  const days: { key: string; label: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(base);
    dt.setDate(base.getDate() - i);
    days.push({
      key: toDateKey(dt),
      label: dt.toLocaleDateString("en-US", { weekday: "narrow" }),
    });
  }
  return days;
}

function formatFrequency(habit: HabitItem): string {
  if (habit.frequency === "daily") return "Daily";
  if (habit.frequency === "per_week") return `${habit.goalCount}d / week`;
  if (habit.frequency === "per_month") return `${habit.goalCount}d / month`;
  return `Every ${habit.goalCount}d`;
}

function countInRange(dates: string[], start: Date, end: Date): number {
  const startKey = toDateKey(start);
  const endKey = toDateKey(end);
  return dates.filter((d) => d >= startKey && d <= endKey).length;
}

function getPeriodProgress(habit: HabitItem, todayKey: string): { done: number; goal: number; label: string } | null {
  const today = parseDateKey(todayKey);
  if (habit.frequency === "per_week") {
    const start = getWeekStart(today);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const done = countInRange(habit.completedDates, start, end);
    return { done, goal: habit.goalCount, label: `${done}/${habit.goalCount} this week` };
  }
  if (habit.frequency === "per_month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const done = countInRange(habit.completedDates, start, end);
    return { done, goal: habit.goalCount, label: `${done}/${habit.goalCount} this month` };
  }
  return null;
}

function computeStreak(habit: HabitItem, todayKey: string): { value: number; unit: string } {
  const today = parseDateKey(todayKey);
  const dates = habit.completedDates;

  if (habit.frequency === "per_week") {
    let weekStart = getWeekStart(today);
    const weekEnd = (start: Date) => {
      const e = new Date(start);
      e.setDate(start.getDate() + 6);
      return e;
    };
    if (countInRange(dates, weekStart, weekEnd(weekStart)) < habit.goalCount) {
      weekStart = new Date(weekStart);
      weekStart.setDate(weekStart.getDate() - 7);
    }
    let streak = 0;
    while (countInRange(dates, weekStart, weekEnd(weekStart)) >= habit.goalCount) {
      streak++;
      weekStart = new Date(weekStart);
      weekStart.setDate(weekStart.getDate() - 7);
    }
    return { value: streak, unit: "w" };
  }

  if (habit.frequency === "per_month") {
    let year = today.getFullYear();
    let month = today.getMonth();
    const monthCount = (y: number, m: number) =>
      countInRange(dates, new Date(y, m, 1), new Date(y, m + 1, 0));
    if (monthCount(year, month) < habit.goalCount) {
      month -= 1;
      if (month < 0) {
        month = 11;
        year -= 1;
      }
    }
    let streak = 0;
    while (monthCount(year, month) >= habit.goalCount) {
      streak++;
      month -= 1;
      if (month < 0) {
        month = 11;
        year -= 1;
      }
    }
    return { value: streak, unit: "m" };
  }

  if (habit.frequency === "every_n_days") {
    const sorted = [...dates].filter((d) => d <= todayKey).sort().reverse();
    if (sorted.length === 0) return { value: 0, unit: "x" };
    const diffDays = (a: string, b: string) =>
      Math.round((parseDateKey(a).getTime() - parseDateKey(b).getTime()) / 86400000);
    if (diffDays(todayKey, sorted[0]) > habit.goalCount) return { value: 0, unit: "x" };
    let streak = 1;
    for (let i = 1; i < sorted.length; i++) {
      if (diffDays(sorted[i - 1], sorted[i]) <= habit.goalCount) streak++;
      else break;
    }
    return { value: streak, unit: "x" };
  }

  // Daily
  const set = new Set(dates);
  const cursor = new Date(today);
  if (!set.has(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (set.has(toDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { value: streak, unit: "d" };
}

function getMonthGrid(year: number, month: number): (string | null)[] {
  const firstDay = new Date(year, month, 1);
  const offset = (firstDay.getDay() + 6) % 7; // Monday start
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(toDateKey(new Date(year, month, d)));
  }
  return cells;
}

export default function HabitsPage() {
  const confirm = useConfirm();
  const cachedHabits = readCache<HabitItem[]>("habits");
  const [todayKey, setTodayKey] = useState("");
  const [view, setView] = useState<HabitsView>("list");
  const [habits, setHabits] = useState<HabitItem[]>(cachedHabits ?? []);
  const [loading, setLoading] = useState(!cachedHabits);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Calendar state
  const [calYear, setCalYear] = useState(2026);
  const [calMonth, setCalMonth] = useState(11);
  const [selectedHabitFilter, setSelectedHabitFilter] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>("");

  // Add form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState<HabitCategory>("Health");
  const [frequency, setFrequency] = useState<HabitFrequency>("daily");
  const [goalCount, setGoalCount] = useState("3");
  const [target, setTarget] = useState("");

  useEffect(() => {
    fetch("/api/habits", { credentials: "include" })
      .then(async (res) => {
        const now = new Date();
        const key = toDateKey(now);
        setTodayKey(key);
        setSelectedDate(key);
        setCalYear(now.getFullYear());
        setCalMonth(now.getMonth());
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load habits");
        const next: HabitItem[] = await res.json();
        writeCache("habits", next);
        setHabits(next);
      })
      .catch((err) => {
        if (!cachedHabits) setError(err instanceof Error ? err.message : "Failed to load habits");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) writeCache("habits", habits);
  }, [habits, loading]);

  const last7Days = todayKey ? getLast7Days(todayKey) : [];
  const doneTodayCount = todayKey
    ? habits.filter((h) => h.completedDates.includes(todayKey)).length
    : 0;

  const filteredHabit =
    selectedHabitFilter === "all"
      ? null
      : habits.find((h) => String(h.id) === selectedHabitFilter) ?? null;
  const monthGrid = getMonthGrid(calYear, calMonth);
  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  function shiftMonth(delta: number) {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  }

  function jumpToToday() {
    if (!todayKey) return;
    const now = parseDateKey(todayKey);
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
    setSelectedDate(todayKey);
  }

  useEffect(() => {
    function onNew() {
      setShowForm(true);
    }
    function onEscape() {
      setShowForm(false);
    }
    window.addEventListener("selfos:new", onNew);
    window.addEventListener("selfos:escape", onEscape);
    return () => {
      window.removeEventListener("selfos:new", onNew);
      window.removeEventListener("selfos:escape", onEscape);
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    const maxGoal = frequency === "per_week" ? 7 : frequency === "per_month" ? 31 : 365;
    const count = frequency === "daily" ? 1 : Math.min(maxGoal, Math.max(1, Number(goalCount) || 1));
    const payload = { name: trimmed, category, frequency, goalCount: count, target: target.trim() };
    const tempId = `temp-${Date.now()}`;
    const optimistic: HabitItem = { id: tempId, ...payload, completedDates: [] };

    setHabits((prev) => [optimistic, ...prev]);
    setName("");
    setGoalCount("3");
    setTarget("");
    setShowForm(false);

    try {
      const res = await fetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not save habit.");
      const created: HabitItem = await res.json();
      setHabits((prev) => prev.map((h) => (h.id === tempId ? created : h)));
    } catch {
      setHabits((prev) => prev.filter((h) => h.id !== tempId));
      setError("Could not save habit. Please try again.");
    }
  }

  async function toggleDate(habitId: string, dateKey: string) {
    setError(null);
    // Optimistic update
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateKey);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dateKey)
            : [...h.completedDates, dateKey],
        };
      })
    );
    const res = await fetch(`/api/habits/${habitId}/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ date: dateKey }),
    });
    if (!res.ok) {
      setError("Could not update completion.");
      const reload = await fetch("/api/habits", { credentials: "include" });
      if (reload.ok) setHabits(await reload.json());
      return;
    }
    const data = await res.json();
    setHabits((prev) =>
      prev.map((h) => (h.id === habitId ? { ...h, completedDates: data.completedDates } : h))
    );
  }

  async function deleteHabit(id: string) {
    const target = habits.find((h) => h.id === id);
    if (!(await confirm("Delete this habit?", target ? `"${target.name}" and its history will be permanently removed.` : undefined))) {
      return;
    }
    setError(null);
    const snapshot = habits;
    setHabits((prev) => prev.filter((h) => h.id !== id));
    if (selectedHabitFilter === id) setSelectedHabitFilter("all");
    if (id.startsWith("temp-")) return;
    try {
      const res = await fetch(`/api/habits/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not delete habit.");
    } catch {
      setHabits(snapshot);
      setError("Could not delete habit.");
    }
  }

  function handleCalendarCellClick(dateKey: string) {
    if (todayKey && dateKey > todayKey) return;
    if (filteredHabit) {
      toggleDate(filteredHabit.id, dateKey);
    }
    setSelectedDate(dateKey);
  }

  if (loading) {
    return <PageSkeleton title="Habits" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to track Habits</h1>
          <p className="text-sm text-muted-foreground">
            Your habits and streaks are saved securely to your account in Neon.
          </p>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Habits</h1>
          <p className="text-sm text-muted-foreground">
            {habits.length === 0
              ? "Build daily, weekly, or custom-goal habits with streaks."
              : `${doneTodayCount} of ${habits.length} done today`}
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cancel" : "+ Add Habit"}
        </Button>
      </div>

      {/* Add Habit Form */}
      {showForm && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Habit</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Gym, Drink 2L water"
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value as HabitCategory)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Goal Type</label>
                <Select value={frequency} onChange={(e) => setFrequency(e.target.value as HabitFrequency)}>
                  <option value="daily">Every day</option>
                  <option value="per_week">Days per week</option>
                  <option value="per_month">Days per month</option>
                  <option value="every_n_days">Every X days</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {frequency === "daily"
                    ? "Target note (optional)"
                    : frequency === "per_week"
                      ? "Days / week (1–7)"
                      : frequency === "per_month"
                        ? "Days / month (1–31)"
                        : "Interval (days)"}
                </label>
                {frequency === "daily" ? (
                  <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g., 30 min, 2 L" />
                ) : (
                  <Input
                    type="number"
                    min="1"
                    max={frequency === "per_week" ? 7 : frequency === "per_month" ? 31 : 365}
                    value={goalCount}
                    onChange={(e) => setGoalCount(e.target.value)}
                    required
                  />
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {frequency === "daily" ? " " : "Target note (optional)"}
                </label>
                {frequency === "daily" ? (
                  <Button type="submit" className="w-full">Save Habit</Button>
                ) : (
                  <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g., 45 min" />
                )}
              </div>
              {frequency !== "daily" && (
                <div className="sm:col-span-2 lg:col-span-5">
                  <Button type="submit" size="sm">Save Habit</Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border pb-px">
        {(["list", "calendar"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setView(tab)}
            className={cn(
              "cursor-pointer border-b-2 px-3 py-2 text-sm font-medium capitalize transition-colors",
              view === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* List View */}
      {view === "list" && (
        habits.length === 0 ? (
          <p className="text-sm text-muted-foreground">No habits yet. Click &ldquo;+ Add Habit&rdquo; to start tracking.</p>
        ) : (
          <div className="space-y-3">
            {habits.map((habit) => {
              const doneToday = todayKey ? habit.completedDates.includes(todayKey) : false;
              const streak = todayKey ? computeStreak(habit, todayKey) : { value: 0, unit: "d" };
              const period = todayKey ? getPeriodProgress(habit, todayKey) : null;

              return (
                <Card key={habit.id}>
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        disabled={!todayKey}
                        onClick={() => todayKey && toggleDate(habit.id, todayKey)}
                        aria-label={`Mark ${habit.name} as ${doneToday ? "not done" : "done"} today`}
                        className={cn(
                          "mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs font-bold transition-colors",
                          doneToday
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input bg-card text-transparent hover:border-primary"
                        )}
                      >
                        ✓
                      </button>
                      <div className="min-w-0 space-y-1">
                        <p className={cn("truncate text-sm font-medium", doneToday ? "text-muted-foreground line-through" : undefined)}>
                          {habit.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CATEGORY_COLORS[habit.category])}>
                            {habit.category}
                          </span>
                          <span className="text-xs text-muted-foreground">{formatFrequency(habit)}</span>
                          {period && (
                            <span className={cn("text-xs font-medium", period.done >= period.goal ? "text-emerald-400" : "text-muted-foreground")}>
                              · {period.label}
                            </span>
                          )}
                          {habit.target && <span className="text-xs text-muted-foreground">· {habit.target}</span>}
                          <span className="text-xs font-semibold text-foreground">
                            · {streak.value}{streak.unit} streak
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <div className="flex items-center gap-1" aria-label="Last 7 days (click to toggle)">
                        {last7Days.map((day) => {
                          const completed = habit.completedDates.includes(day.key);
                          const isToday = day.key === todayKey;
                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => toggleDate(habit.id, day.key)}
                              title={`Toggle ${day.key}`}
                              className={cn(
                                "flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[11px] font-medium transition-colors",
                                completed
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-secondary text-muted-foreground hover:bg-accent",
                                isToday ? "ring-1 ring-primary/40" : undefined
                              )}
                            >
                              {day.label}
                            </button>
                          );
                        })}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedHabitFilter(String(habit.id));
                          setView("calendar");
                        }}
                      >
                        Calendar
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => deleteHabit(habit.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}

      {/* Calendar View (All habits or single habit + edit past days) */}
      {view === "calendar" && (
        habits.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a habit first to use the calendar.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => shiftMonth(-1)}>←</Button>
                <span className="min-w-36 text-center text-sm font-semibold">{monthLabel}</span>
                <Button variant="outline" size="sm" onClick={() => shiftMonth(1)}>→</Button>
                <Button variant="secondary" size="sm" onClick={jumpToToday}>Today</Button>
              </div>
              <div className="w-52">
                <Select value={selectedHabitFilter} onChange={(e) => setSelectedHabitFilter(e.target.value)}>
                  <option value="all">All habits</option>
                  {habits.map((h) => (
                    <option key={h.id} value={String(h.id)}>{h.name}</option>
                  ))}
                </Select>
              </div>
            </div>

            <Card>
              <CardContent className="p-4">
                <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
                  {WEEKDAYS.map((wd) => (
                    <div key={wd}>{wd}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {monthGrid.map((dateKey, idx) => {
                    if (!dateKey) return <div key={`empty-${idx}`} className="h-12" />;

                    const dayNum = Number(dateKey.slice(8, 10));
                    const isFuture = todayKey ? dateKey > todayKey : false;
                    const isToday = dateKey === todayKey;
                    const isSelected = dateKey === selectedDate;

                    const doneCount = filteredHabit
                      ? (filteredHabit.completedDates.includes(dateKey) ? 1 : 0)
                      : habits.filter((h) => h.completedDates.includes(dateKey)).length;
                    const totalCount = filteredHabit ? 1 : habits.length;
                    const ratio = totalCount > 0 ? doneCount / totalCount : 0;

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        disabled={isFuture}
                        onClick={() => handleCalendarCellClick(dateKey)}
                        className={cn(
                          "flex h-12 flex-col items-center justify-center rounded-md border text-xs transition-colors",
                          isFuture
                            ? "cursor-not-allowed border-transparent text-muted-foreground/40"
                            : "cursor-pointer border-border hover:border-primary/60",
                          ratio === 1 && !isFuture
                            ? "bg-emerald-400 text-zinc-950 border-emerald-400"
                            : ratio > 0 && !isFuture
                              ? "bg-emerald-400/25 text-emerald-200 border-emerald-400/20"
                              : !isFuture
                                ? "bg-secondary text-foreground"
                                : undefined,
                          isSelected ? "ring-2 ring-ring" : isToday ? "ring-1 ring-primary/50" : undefined
                        )}
                      >
                        <span className="font-medium">{dayNum}</span>
                        {!isFuture && !filteredHabit && doneCount > 0 && (
                          <span className={cn("text-[10px]", ratio === 1 ? "text-zinc-950/80" : "text-emerald-200")}>
                            {doneCount}/{totalCount}
                          </span>
                        )}
                        {!isFuture && filteredHabit && doneCount === 1 && (
                          <span className="text-[10px]">✓</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {filteredHabit
                    ? "Click any past day or today to toggle completion."
                    : "Select any day below to edit past completions for each habit."}
                </p>
              </CardContent>
            </Card>

            {/* Day Editor Panel (for editing past dates cleanly) */}
            {selectedDate && !filteredHabit && (
              <Card>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">
                      {parseDateKey(selectedDate).toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    <span className="text-xs text-muted-foreground">Click to toggle</span>
                  </div>
                  <div className="space-y-2">
                    {habits.map((habit) => {
                      const done = habit.completedDates.includes(selectedDate);
                      return (
                        <label
                          key={habit.id}
                          className="flex cursor-pointer items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-accent"
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => toggleDate(habit.id, selectedDate)}
                              className="h-4 w-4 accent-primary"
                            />
                            <span className={cn("text-sm", done ? "text-muted-foreground line-through" : "font-medium")}>
                              {habit.name}
                            </span>
                          </div>
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CATEGORY_COLORS[habit.category])}>
                            {habit.category}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )
      )}
    </div>
  );
}
