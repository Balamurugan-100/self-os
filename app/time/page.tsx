"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState, useEffect } from "react";

interface TimeEntry {
  id: number;
  title: string;
  category: string;
  start: Date;
}

export default function TimePage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("work");
  const [startTime, setStartTime] = useState("");
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);

  useEffect(() => {
    const now = new Date();
    setStartTime(now.toISOString());
    setTimeEntries([
      { id: 1, title: "Work Project", category: "work", start: now },
      { id: 2, title: "Study", category: "study", start: now },
      { id: 3, title: "Break", category: "break", start: now },
    ]);
  }, []);

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Time Tracker</h1>
          <p className="text-gray-600">Track time and focus sessions</p>
        </div>

        {/* Add Time Entry Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-4 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Work Project, Study session"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="work">Work</option>
                <option value="study">Study</option>
                <option value="break">Break</option>
                <option value="personal">Personal</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
              <Input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              />
            </div>
            <Button type="submit" className="mt-4 md:mt-0 col-span-4">
              Start Tracking
            </Button>
          </form>
        </div>

        {/* Time Entries List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {timeEntries.map((entry) => (
            <Card key={entry.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{entry.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">{entry.category}</p>
                <p className="mt-1 text-xs text-gray-400">
                  Started: {entry.start.toLocaleTimeString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}