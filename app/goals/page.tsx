"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";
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

const CATEGORY_COLORS: Record<string, string> = {
  Reading: "bg-amber-400/15 text-amber-300",
  Career: "bg-[#7b7bff]/15 text-[#a5a5ff]",
  Fitness: "bg-emerald-400/15 text-emerald-300",
  Finance: "bg-indigo-400/15 text-indigo-300",
  Education: "bg-purple-400/15 text-purple-300",
  Personal: "bg-teal-400/15 text-teal-300",
  Other: "bg-white/[0.06] text-zinc-400",
};

export default function GoalsPage() {
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [activeTab, setActiveTab] = useState<GoalTab>("short");
  const [loading, setLoading] = useState(true);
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
        setGoals(await res.json());
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load goals"))
      .finally(() => setLoading(false));
  }, []);

  const visibleGoals =
    activeTab === "all" ? goals : goals.filter((g) => g.horizon === activeTab);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    const target = Number(targetValue);
    if (!trimmed || !(target > 0)) return;
    setError(null);

    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: trimmed,
        horizon,
        category,
        target,
        unit: unit.trim(),
      }),
    });
    if (!res.ok) {
      setError("Could not save goal.");
      return;
    }
    const created: GoalItem = await res.json();
    setGoals((prev) => [created, ...prev]);
    setActiveTab(created.horizon);
    setTitle("");
    setTargetValue("");
    setShowForm(false);
  }

  async function updateGoal(id: string, patch: { current?: number; horizon?: GoalHorizon }) {
    setError(null);
    const res = await fetch(`/api/goals/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      setError("Could not update goal.");
      return;
    }
    const updated: GoalItem = await res.json();
    setGoals((prev) => prev.map((g) => (g.id === id ? updated : g)));
  }

  async function deleteGoal(id: string) {
    setError(null);
    const res = await fetch(`/api/goals/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) {
      setError("Could not delete goal.");
      return;
    }
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading goals...</p>;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to track Goals</h1>
          <p className="text-sm text-muted-foreground">
            Your short-term, long-term, and parked goals are saved securely to your account in Neon.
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
          <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
          <p className="text-sm text-muted-foreground">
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Goal</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Atomic Habits"
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Timeframe</label>
                <Select value={horizon} onChange={(e) => setHorizon(e.target.value as GoalHorizon)}>
                  <option value="short">Now</option>
                  <option value="long">Long-term</option>
                  <option value="not_now">Someday</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Target</label>
                <Input
                  type="number"
                  min="1"
                  step="any"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder="e.g., 27"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Unit (optional)</label>
                <Input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g., chapters, pages"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-5">
                <Button type="submit" size="sm">Save Goal</Button>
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
                "shrink-0 cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {visibleGoals.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {activeTab === "all"
            ? "No goals yet. Click \"+ Add Goal\" to get started."
            : `No ${HORIZON_LABELS[activeTab].toLowerCase()} goals yet.`}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleGoals.map((goal) => {
            const progress = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
            const done = goal.current >= goal.target;

            return (
              <Card key={goal.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className={cn("truncate text-sm font-semibold", done ? "text-muted-foreground line-through" : undefined)}>
                        {goal.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CATEGORY_COLORS[goal.category] ?? CATEGORY_COLORS.Other)}>
                          {goal.category}
                        </span>
                        {activeTab === "all" && (
                          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                            {HORIZON_LABELS[goal.horizon]}
                          </span>
                        )}
                        {done && (
                          <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-300">
                            Done
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        <span className="font-semibold text-foreground">{goal.current}</span> / {goal.target}{goal.unit ? ` ${goal.unit}` : ""}
                      </span>
                      <span>{progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className={cn("h-full rounded-full transition-all", done ? "bg-emerald-400" : "bg-[#7b7bff]")}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={goal.current <= 0}
                        onClick={() => updateGoal(goal.id, { current: goal.current - 1 })}
                      >
                        -1
                      </Button>
                      <Button
                        size="sm"
                        disabled={done}
                        onClick={() => updateGoal(goal.id, { current: goal.current + 1 })}
                      >
                        +1{goal.unit ? ` ${goal.unit.replace(/s$/, "")}` : ""}
                      </Button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Select
                        aria-label="Move timeframe"
                        value={goal.horizon}
                        onChange={(e) => updateGoal(goal.id, { horizon: e.target.value as GoalHorizon })}
                        className="h-8 w-24 px-2 text-xs"
                      >
                        <option value="short">Now</option>
                        <option value="long">Long-term</option>
                        <option value="not_now">Someday</option>
                      </Select>
                      <Button variant="outline" size="sm" onClick={() => deleteGoal(goal.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
