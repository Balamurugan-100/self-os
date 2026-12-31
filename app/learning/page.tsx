"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function LearningPage() {
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [status, setStatus] = useState("not-started");

  const courses = [
    { id: 1, title: "React.js Masterclass", provider: "Udemy", status: "completed" },
    { id: 2, title: "TypeScript Fundamentals", provider: "Frontend Masters", status: "in-progress" },
    { id: 3, title: "Data Structures", provider: "Coursera", status: "not-started" },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Learning Tracker</h1>
          <p className="text-gray-600">Track courses and skills you're learning</p>
        </div>

        {/* Add Course Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-3 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Course or skill title"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Provider</label>
              <Input
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                placeholder="e.g., Udemy, Coursera, self-study"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="not-started">Not Started</option>
                <option value="in-progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <Button type="submit" className="mt-4">
              Add Course
            </Button>
          </form>
        </div>

        {/* Courses List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{course.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">{course.provider}</p>
                <div className="mt-2">
                  <span className="text-xs text-gray-400">Status: {course.status}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}