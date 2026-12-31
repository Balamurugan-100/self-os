"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function TasksPage() {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDate, setDueDate] = useState("");

  const tasks = [
    { id: 1, title: "Finish project proposal", priority: "high", due: "2024-01-15", completed: false },
    { id: 2, title: "Buy groceries", priority: "low", due: "2024-01-10", completed: true },
    { id: 3, title: "Call dentist", priority: "medium", due: "2024-01-12", completed: false },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Tasks</h1>
          <p className="text-gray-600">Manage your todo list and projects</p>
        </div>

        {/* Add Task Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-5 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Task Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What needs to be done?"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              />
            </div>
            <div />
            <Button type="submit" className="mt-4 md:mt-0 col-span-5">
              Add Task
            </Button>
          </form>
        </div>

        {/* Tasks List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {tasks.map((task) => (
            <Card key={task.id} className="border-gray-200">
              <CardHeader className="p-3">
                <CardTitle className="font-medium">{task.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">
                  {task.priority} priority {task.due && <span className="ml-2">due {task.due}</span>}
                </p>
                {task.completed && (
                  <p className="mt-1 text-xs text-green-500">Completed</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}