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

type GoalHorizon = "short" | "long" | "not_now";
type GoalTab = GoalHorizon | "all";

interface GoalItem {
  id: string;
  title: string;
  category: string;
  horizon: GoalHorizon;
  target: number;
  current: number;
  unit: string;
  status: string;
}

const HORIZON_TABS: { id: GoalTab; label: string }[] = [
  { id: "short", label: "Now" },
  { id: "long", label: "Long-term" },
  { id: "not_now", label: "Someday" },
  { id: "all", label: "All" },
];

const HORIZON_LABELS: Record<GoalHorizon, string> = {
  short: "Now",
  long: "Long-term",
  not_now: "Someday",
};

const CATEGORIES = ["Reading", "Career", "Fitness", "Finance", "Education", "Personal", "Other"];

const CATEGORY_DOT: Record<string, string> = {
  Reading: "bg-amber-400",
  Career: "bg-[#8b8bff]",
  Fitness: "bg-emerald-400",
  Finance: "bg-sky-400",
  Education: "bg-purple-400",
  Personal: "bg-teal-400",
  Other: "bg-zinc-400",
};

export default function GoalsPage() {
  const confirm = useConfirm();
  const cachedGoals = readCache<GoalItem[]>("goals");
  const [goals, setGoals] = useState<GoalItem[]>(cachedGoals ?? []);
  const [activeTab, setActiveTab] = useState<GoalTab>("short");
  const [loading, setLoading] = useState(!cachedGoals);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [horizon, setHorizon] = useState<GoalHorizon>("short");
  const [category, setCategory] = useState("Reading");
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("chapters");

  useEffect(() => {
    fetch("/api/goals", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load goals");
        const next: GoalItem[] = await res.json();
        writeCache("goals", next);
        setGoals(next);
      })
      .catch((err) => {
        if (!cachedGoals) setError(err instanceof Error ? err.message : "Failed to load goals");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) writeCache("goals", goals);
  }, [goals, loading]);

  useEffect(() => {
    function onNew() {
      setShowForm(true);
      if (activeTab !== "all") setHorizon(activeTab);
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
  }, [activeTab]);

  const visibleGoals =
    activeTab === "all" ? goals : goals.filter((g) => g.horizon === activeTab);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    const target = Number(targetValue);
    if (!trimmed || !(target > 0)) return;
    setError(null);

    const payload = { title: trimmed, horizon, category, target, unit: unit.trim() };
    const tempId = `temp-${Date.now()}`;
    const optimistic: GoalItem = { id: tempId, ...payload, current: 0, status: "active" };

    setGoals((prev) => [optimistic, ...prev]);
    setActiveTab(horizon);
    setTitle("");
    setTargetValue("");
    setShowForm(false);

    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not save goal.");
      const created: GoalItem = await res.json();
      setGoals((prev) => prev.map((g) => (g.id === tempId ? created : g)));
    } catch {
      setGoals((prev) => prev.filter((g) => g.id !== tempId));
      setError("Could not save goal.");
    }
  }

  async function updateGoal(id: string, patch: { current?: number; horizon?: GoalHorizon }) {
    setError(null);
    const prevSnapshot = goals;

    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const current =
          patch.current !== undefined
            ? Math.max(0, Math.min(g.target, patch.current))
            : g.current;
        const nextHorizon = patch.horizon ?? g.horizon;
        return {
          ...g,
          current,
          horizon: nextHorizon,
          status: current >= g.target ? "achieved" : "active",
        };
      })
    );

    if (id.startsWith("temp-")) return;

    try {
      const res = await fetch(`/api/goals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Could not update goal.");
      const updated: GoalItem = await res.json();
      setGoals((prev) => prev.map((g) => (g.id === id ? updated : g)));
    } catch {
      setGoals(prevSnapshot);
      setError("Could not update goal.");
    }
  }

  async function deleteGoal(id: string) {
    const target = goals.find((g) => g.id === id);
    if (!(await confirm("Delete this goal?", target ? `"${target.title}" will be permanently removed.` : undefined))) {
      return;
    }
    setError(null);
    const prevSnapshot = goals;
    setGoals((prev) => prev.filter((g) => g.id !== id));

    if (id.startsWith("temp-")) return;

    try {
      const res = await fetch(`/api/goals/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not delete goal.");
    } catch {
      setGoals(prevSnapshot);
      setError("Could not delete goal.");
    }
  }

  if (loading) {
    return <PageSkeleton title="Goals" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to track Goals</h1>
          <p className="text-sm text-muted-foreground">
            Your goals are saved securely to your account in Neon.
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
        <p className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track books, projects, and targets one step at a time.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            if (!showForm && activeTab !== "all") setHorizon(activeTab);
            setShowForm((v) => !v);
          }}
        >
          {showForm ? "Cancel" : "+ Add Goal"}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Goal</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Atomic Habits"
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Timeframe</label>
                <Select value={horizon} onChange={(e) => setHorizon(e.target.value as GoalHorizon)}>
                  <option value="short">Now</option>
                  <option value="long">Long-term</option>
                  <option value="not_now">Someday</option>
                </Select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Target</label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder="e.g., 33"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Unit</label>
                <Input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="chapters"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-5 flex items-center gap-3">
                <Button type="submit" size="sm">Save Goal</Button>
                <span className="text-xs text-muted-foreground">Press Enter to save · Esc to close</span>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Horizon Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {HORIZON_TABS.map((tab) => {
          const count = tab.id === "all" ? goals.length : goals.filter((g) => g.horizon === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "shrink-0 cursor-pointer border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
              <span className="ml-1.5 font-mono text-xs tabular-nums text-muted-foreground">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Spacious Linear-style Goal Rows */}
      {visibleGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-sm text-foreground/80">
            {activeTab === "all"
              ? "No goals yet."
              : `No ${HORIZON_LABELS[activeTab].toLowerCase()} goals yet.`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Press <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px]">N</kbd> or click &ldquo;+ Add Goal&rdquo; to create one.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {visibleGoals.map((goal) => {
            const progress = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
            const done = goal.current >= goal.target;
            const dotColor = CATEGORY_DOT[goal.category] ?? CATEGORY_DOT.Other;

            return (
              <div
                key={goal.id}
                className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between"
              >
                {/* Left: Title, Meta & Progress */}
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h3
                      className={cn(
                        "text-[15px] font-medium tracking-tight",
                        done ? "text-muted-foreground line-through" : "text-foreground"
                      )}
                    >
                      {goal.title}
                    </h3>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />
                      {goal.category}
                    </span>
                    {activeTab === "all" && (
                      <span className="text-xs text-muted-foreground">· {HORIZON_LABELS[goal.horizon]}</span>
                    )}
                    {done && (
                      <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        Done
                      </span>
                    )}
                  </div>

                  <div className="flex max-w-lg items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-150",
                          done ? "bg-emerald-400" : "bg-[#8b8bff]"
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-foreground/85">
                      {goal.current} / {goal.target}{goal.unit ? ` ${goal.unit}` : ""}
                    </span>
                    <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {progress}%
                    </span>
                  </div>
                </div>

                {/* Right: Single-line aligned controls */}
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={goal.current <= 0}
                    onClick={() => updateGoal(goal.id, { current: goal.current - 1 })}
                    className="h-8 w-8 p-0 font-mono text-sm"
                    aria-label="Decrement progress"
                  >
                    −
                  </Button>
                  <Button
                    size="sm"
                    disabled={done}
                    onClick={() => updateGoal(goal.id, { current: goal.current + 1 })}
                    className="h-8 px-3 font-medium"
                  >
                    +1
                  </Button>
                  <Select
                    aria-label="Move timeframe"
                    value={goal.horizon}
                    onChange={(e) => updateGoal(goal.id, { horizon: e.target.value as GoalHorizon })}
                    className="h-8 w-28 px-2 text-xs"
                  >
                    <option value="short">Now</option>
                    <option value="long">Long-term</option>
                    <option value="not_now">Someday</option>
                  </Select>
                  <button
                    type="button"
                    onClick={() => deleteGoal(goal.id)}
                    aria-label="Delete goal"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-red-400/10 hover:text-red-300"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
