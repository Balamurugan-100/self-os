"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input, Select } from "./ui/input";
import { cn } from "@/lib/utils";

interface BudgetItem {
  id: string;
  name: string;
  category: string;
  allocated: number;
  spent: number;
  remaining: number;
  pct: number;
}

function toDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function BudgetsCard({
  categories,
  hidden,
  onExportCsv,
}: {
  categories: string[];
  hidden: boolean;
  onExportCsv: () => void;
}) {
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [category, setCategory] = useState(categories[0] ?? "Food & Drinks");
  const [amount, setAmount] = useState("");
  const [showForm, setShowForm] = useState(false);

  async function refresh() {
    const res = await fetch(`/api/budgets?today=${toDateKey(new Date())}`, { credentials: "include" });
    if (res.ok) setItems(await res.json());
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/budgets?today=${toDateKey(new Date())}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) setItems(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const allocated = Number(amount);
    if (!category || !(allocated > 0)) return;
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ category, allocated }),
    });
    if (res.ok) {
      setAmount("");
      setShowForm(false);
      await refresh();
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/budgets?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) setItems((prev) => prev.filter((b) => b.id !== id));
  }

  const fmt = (v: number) => (hidden ? "••••" : `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle>Monthly Budgets</CardTitle>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onExportCsv}>
            Export CSV
          </Button>
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "+ Budget"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {showForm && (
          <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 min-w-44 flex-1">
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Input
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Monthly cap (₹)"
              className="w-36"
              required
            />
            <Button type="submit" size="sm">Save</Button>
          </form>
        )}

        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No category budgets yet. Add a monthly cap to get alerts at 80% and 100%.
          </p>
        ) : (
          <div className="space-y-3">
            {items.map((b) => {
              const barColor = b.pct >= 100 ? "bg-red-400" : b.pct >= 80 ? "bg-amber-400" : "bg-emerald-400";
              return (
                <div key={b.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{b.category}</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "tabular-nums",
                          b.pct >= 100 ? "font-semibold text-red-400" : b.pct >= 80 ? "text-amber-300" : "text-muted-foreground"
                        )}
                      >
                        {fmt(b.spent)} / {fmt(b.allocated)} ({b.pct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="cursor-pointer text-muted-foreground hover:text-red-400"
                        aria-label={`Delete ${b.category} budget`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn("h-full rounded-full transition-all", barColor)}
                      style={{ width: `${Math.min(100, b.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
