"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";

interface CourseItem {
  id: number;
  title: string;
  provider: string;
  status: "not-started" | "in-progress" | "completed";
}

const NEXT_STATUS: Record<CourseItem["status"], CourseItem["status"]> = {
  "not-started": "in-progress",
  "in-progress": "completed",
  completed: "not-started",
};

export default function LearningPage() {
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [status, setStatus] = useState<CourseItem["status"]>("not-started");
  const [courses, setCourses] = useState<CourseItem[]>([
    { id: 1, title: "React.js Masterclass", provider: "Udemy", status: "completed" },
    { id: 2, title: "TypeScript Fundamentals", provider: "Frontend Masters", status: "in-progress" },
    { id: 3, title: "Data Structures", provider: "Coursera", status: "not-started" },
  ]);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setCourses((prev) => [{ id: Date.now(), title: trimmed, provider: provider.trim(), status }, ...prev]);
    setTitle("");
    setProvider("");
  }

  function cycleStatus(id: number) {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, status: NEXT_STATUS[c.status] } : c)));
  }

  function deleteCourse(id: number) {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Learning Tracker</h1>
        <p className="text-sm text-muted-foreground">Track courses and skills you are learning.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Course or Skill</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Course or skill title" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Provider</label>
              <Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g., Udemy, Coursera" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value as CourseItem["status"])}>
                <option value="not-started">Not Started</option>
                <option value="in-progress">In Progress</option>
                <option value="completed">Completed</option>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">Add Course</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {courses.length === 0 ? (
        <p className="text-sm text-muted-foreground">No courses yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id}>
              <CardHeader>
                <CardTitle>{course.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{course.provider || "Self-study"}</p>
                <p className="text-xs font-medium capitalize text-muted-foreground">
                  {course.status.replace("-", " ")}
                </p>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => cycleStatus(course.id)}>
                    Next Status
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => deleteCourse(course.id)}>
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
