"use client";

import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { useState } from "react";

export default function Dashboard() {
  const [showWelcome, setShowWelcome] = useState(true);

  return (
    <main className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-7xl mx-auto px-4">
        {showWelcome && (
          <div className="text-center py-20">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">
              Welcome to Your Things Portal
            </h1>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
              Track your reading, learning, finance, health, time, tasks, and goals all in one place.
            </p>
            <Button
              onClick={() => setShowWelcome(false)}
              className="mt-6 px-6 py-3 text-lg"
            >
              Get Started
            </Button>
          </div>
        )}

        <section className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Reading Card */}
          <Card>
            <CardHeader>
              <CardTitle>Reading</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Track books and articles you've read</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/reading"}
              >
                View Reading
              </Button>
            </CardContent>
          </Card>

          {/* Learning Card */}
          <Card>
            <CardHeader>
              <CardTitle>Learning</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Track courses and skills you're learning</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/learning"}
              >
                View Learning
              </Button>
            </CardContent>
          </Card>

          {/* Finance Card */}
          <Card>
            <CardHeader>
              <CardTitle>Finance</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Track income, expenses, and budgets</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/finance"}
              >
                View Finance
              </Button>
            </CardContent>
          </Card>

          {/* Health Card */}
          <Card>
            <CardHeader>
              <CardTitle>Health</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Track workouts and health metrics</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/health"}
              >
                View Health
              </Button>
            </CardContent>
          </Card>

          {/* Time Card */}
          <Card>
            <CardHeader>
              <CardTitle>Time</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Track time and focus sessions</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/time"}
              >
                View Time
              </Button>
            </CardContent>
          </Card>

          {/* Tasks Card */}
          <Card>
            <CardHeader>
              <CardTitle>Tasks</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Manage your todo list and projects</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/tasks"}
              >
                View Tasks
              </Button>
            </CardContent>
          </Card>

          {/* Goals Card */}
          <Card>
            <CardHeader>
              <CardTitle>Goals</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-gray-500">Set and track long-term goals</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.href="/goals"}
              >
                View Goals
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}