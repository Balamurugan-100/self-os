"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface HealthItem {
  id: number;
  type: "workout" | "metric";
  title: string;
  description: string;
  duration: number;
  calories: number;
}

export default function HealthPage() {
  const [type, setType] = useState<HealthItem["type"]>("workout");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("30");
  const [calories, setCalories] = useState("");
  const [entries, setEntries] = useState<HealthItem[]>([
    { id: 1, type: "workout", title: "Morning Run", description: "5 km pace", duration: 30, calories: 300 },
    { id: 2, type: "workout", title: "Gym Session", description: "Upper body", duration: 45, calories: 400 },
    { id: 3, type: "metric", title: "Sleep", description: "7.5 hrs", duration: 0, calories: 0 },
  ]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setEntries((prev) => [
      {
        id: Date.now(),
        type,
        title: trimmed,
        description: description.trim(),
        duration: Math.max(0, Number(duration) || 0),
        calories: Math.max(0, Number(calories) || 0),
      },
      ...prev,
    ]);
    setTitle("");
    setDescription("");
    setDuration("30");
    setCalories("");
  }

  function deleteEntry(id: number) {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Health Tracker</h1>
        <p className="text-sm text-muted-foreground">Log workouts and health metrics.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Health Entry</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Type</label>
              <Select value={type} onChange={(e) => setType(e.target.value as HealthItem["type"])}>
                <option value="workout">Workout</option>
                <option value="metric">Metric</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Morning Run" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Notes</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g., 5 km or 7.5 hrs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Duration (min)</label>
              <Input type="number" min="0" value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Calories</label>
              <Input type="number" min="0" value={calories} onChange={(e) => setCalories(e.target.value)} placeholder="Optional" />
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <Button type="submit">Add Entry</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No health entries yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <Card key={entry.id}>
              <CardHeader>
                <CardTitle>{entry.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs font-medium capitalize text-muted-foreground">{entry.type}</p>
                {entry.description && <p className="text-sm text-muted-foreground">{entry.description}</p>}
                <div className="flex gap-4 text-xs text-muted-foreground">
                  {entry.duration > 0 && <span>{entry.duration} min</span>}
                  {entry.calories > 0 && <span>{entry.calories} kcal</span>}
                </div>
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
