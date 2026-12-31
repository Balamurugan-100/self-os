"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function GoalsPage() {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("career");
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("");

  const goals = [
    { id: 1, title: "Read 12 books", category: "reading", target: 12, unit: "books", current: 3 },
    { id: 2, title: "Learn React", category: "career", target: 1, unit: "course", current: 0 },
    { id: 3, title: "Run a marathon", category: "fitness", target: 42.2, unit: "km", current: 0 },
  ];

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Goals</h1>
          <p className="text-gray-600">Set and track long-term goals</p>
        </div>

        {/* Add Goal Form */}
        <div className="card mb-6">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-5 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Goal Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What do you want to achieve?"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
              >
                <option value="career">Career</option>
                <option value="fitness">Fitness</option>
                <option value="finance">Finance</option>
                <option value="reading">Reading</option>
                <option value="education">Education</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target Value</label>
              <Input
                type="number"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
                placeholder="e.g., 12"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Unit</label>
              <Input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g., books, kg, $, miles"
              />
            </div>
            <Button type="submit" className="mt-4 md:mt-0 col-span-5">
              Set Goal
            </Button>
          </form>
        </div>

        {/* Goals Progress List */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {goals.map((goal) => {
            const progress = goal.target > 0 ? Math.round((goal.current / goal.target) * 100) : 0;
            return (
              <Card key={goal.id} className="border-gray-200">
                <CardHeader className="p-3">
                  <CardTitle className="font-medium">{goal.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-500">{goal.category}</p>
                  <div className="mt-2">
                    <p className="font-medium">{goal.current}{goal.unit}</p>
                    <p className="text-xs text-gray-400">of {goal.target}{goal.unit}</p>
                  </div>
                  <div className="mt-3">
                    <div className="bg-gray-200 rounded-full h-2">
                      <div
                        className={`bg-blue-500 rounded-full h-2 w-${progress}%`}
                        style={{ transition: "width 0.3s ease" }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-400 ml-2">{progress}%</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </main>
  );
}