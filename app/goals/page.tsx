"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface GoalItem {
  id: number;
  title: string;
  category: string;
  target: number;
  current: number;
  unit: string;
}

export default function GoalsPage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("career");
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("");
  const [goals, setGoals] = useState<GoalItem[]>([
    { id: 1, title: "Read 12 books", category: "reading", target: 12, current: 3, unit: "books" },
    { id: 2, title: "Ship Things Portal", category: "career", target: 4, current: 2, unit: "milestones" },
    { id: 3, title: "Run 100 km", category: "fitness", target: 100, current: 24, unit: "km" },
  ]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    const target = Number(targetValue);
    if (!trimmed || !(target > 0)) return;
    setGoals((prev) => [
      { id: Date.now(), title: trimmed, category, target, current: 0, unit: unit.trim() || "units" },
      ...prev,
    ]);
    setTitle("");
    setTargetValue("");
    setUnit("");
  }

  function incrementGoal(id: number) {
    setGoals((prev) =>
      prev.map((g) => (g.id === id ? { ...g, current: Math.min(g.target, g.current + 1) } : g))
    );
  }

  function deleteGoal(id: number) {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
        <p className="text-sm text-muted-foreground">Set targets and track your progress over time.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Goal</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you want to achieve?" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="career">Career</option>
                <option value="fitness">Fitness</option>
                <option value="finance">Finance</option>
                <option value="reading">Reading</option>
                <option value="education">Education</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Target</label>
              <Input type="number" min="1" step="any" value={targetValue} onChange={(e) => setTargetValue(e.target.value)} placeholder="e.g., 12" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Unit</label>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g., books, km" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit">Set Goal</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {goals.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet. Add one above.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((goal) => {
            const progress = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
            return (
              <Card key={goal.id}>
                <CardHeader>
                  <CardTitle>{goal.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="capitalize">{goal.category}</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-sm">
                    <span className="font-semibold">{goal.current}</span> / {goal.target} {goal.unit}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => incrementGoal(goal.id)} disabled={goal.current >= goal.target}>
                      +1 {goal.unit}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => deleteGoal(goal.id)}>
                      Delete
                    </Button>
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
