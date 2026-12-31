"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function HealthPage() {
  const [type, setType] = useState("workout");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(0);

  const workouts = [
    { id: 1, type: "workout", title: "Morning Run", duration: 30, calories: 300 },
    { id: 2, type: "workout", title: "Gym Session", duration: 45, calories: 400 },
    { id: 3, type: "metric", title: "Sleep", duration: 0, calories: 0 },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Health Tracker</h1>
          <p className="text-gray-600">Track workouts and health metrics</p>
        </div>

        {/* Add Health Entry Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-4 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="workout">Workout</option>
                <option value="metric">Metric</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Run, Gym Session"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Duration (min)</label>
              <Input
                type="number"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                min="0"
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              />
            </div>
            <Button type="submit" className="mt-4 md:mt-0 col-span-4">
              Add Entry
            </Button>
          </form>
        </div>

        {/* Workouts/Metrics List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workouts.map((w) => (
            <Card key={w.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{w.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">{w.type}</p>
                {w.duration > 0 && (
                  <p className="mt-1">
                    <span className="text-xs text-gray-400">Duration: </span>{w.duration} min
                  </p>
                )}
                {w.calories > 0 && (
                  <p className="mt-1">
                    <span className="text-xs text-gray-400">Calories: </span>{w.calories}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}