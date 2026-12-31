import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

const SECTIONS = [
  { href: "/tasks", title: "Tasks", description: "Manage your todo list, priorities, and due dates." },
  { href: "/time", title: "Time", description: "Log focus sessions and track where your hours go." },
  { href: "/goals", title: "Goals", description: "Set long-term targets and update your progress." },
  { href: "/reading", title: "Reading", description: "Track books and articles with status and progress." },
  { href: "/learning", title: "Learning", description: "Keep track of courses and skills in progress." },
  { href: "/finance", title: "Finance", description: "Log income and expenses with live totals." },
  { href: "/health", title: "Health", description: "Record workouts, durations, and health notes." },
];

export default function Dashboard() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Jump into any tracker below. Data is currently stored in local preview state until Neon DB is connected.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((section) => (
          <Link key={section.href} href={section.href} className="group block">
            <Card className="h-full transition-colors group-hover:border-primary/40">
              <CardHeader>
                <CardTitle>{section.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-4">
                <p className="text-sm text-muted-foreground">{section.description}</p>
                <span className="text-sm font-medium text-primary group-hover:underline">
                  Open {section.title} →
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}
