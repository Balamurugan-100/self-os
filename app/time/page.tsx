"use client";

import { useState, useEffect, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface TimeEntry {
  id: number;
  title: string;
  category: string;
  start: string;
  durationMinutes: number;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function TimePage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("work");
  const [startTime, setStartTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [entries, setEntries] = useState<TimeEntry[]>([]);

  useEffect(() => {
    const now = toLocalDateTimeInput(new Date());
    setStartTime(now);
    setEntries([
      { id: 1, title: "Deep work sprint", category: "work", start: now, durationMinutes: 90 },
      { id: 2, title: "TypeScript reading", category: "study", start: now, durationMinutes: 45 },
    ]);
  }, []);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setEntries((prev) => [
      {
        id: Date.now(),
        title: trimmed,
        category,
        start: startTime || toLocalDateTimeInput(new Date()),
        durationMinutes: Math.max(0, Number(durationMinutes) || 0),
      },
      ...prev,
    ]);
    setTitle("");
    setDurationMinutes("30");
  }

  function deleteEntry(id: number) {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  const totalMinutes = entries.reduce((sum, item) => sum + item.durationMinutes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Time Tracker</h1>
        <p className="text-sm text-muted-foreground">
          {entries.length} sessions · {totalMinutes} min logged
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Log Session</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Focus session" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="work">Work</option>
                <option value="study">Study</option>
                <option value="break">Break</option>
                <option value="personal">Personal</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Start</label>
              <Input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Minutes</label>
              <Input type="number" min="0" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <Button type="submit">Add Session</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sessions logged yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <Card key={entry.id}>
              <CardHeader>
                <CardTitle>{entry.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="capitalize text-muted-foreground">{entry.category}</span>
                  <span className="font-medium">{entry.durationMinutes} min</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Started: {new Date(entry.start).toLocaleString()}
                </p>
                <Button variant="outline" size="sm" onClick={() => deleteEntry(entry.id)}>
                  Delete
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
