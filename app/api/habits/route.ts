import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const VALID_FREQUENCIES = new Set(["daily", "per_week", "per_month", "every_n_days"]);

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const [habits, logs] = await Promise.all([
    sql`
      SELECT id, name, category, frequency, goal_count, target, created_at
      FROM habits
      WHERE user_id = ${user.id}
      ORDER BY created_at DESC
    `,
    sql`
      SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS completed_date
      FROM habit_logs
      WHERE user_id = ${user.id}
    `,
  ]);

  const logMap = new Map<string, string[]>();
  for (const row of logs) {
    const habitId = String(row.habit_id);
    const list = logMap.get(habitId) ?? [];
    list.push(String(row.completed_date));
    logMap.set(habitId, list);
  }

  return NextResponse.json(
    habits.map((h) => ({
      id: String(h.id),
      name: String(h.name),
      category: String(h.category),
      frequency: String(h.frequency),
      goalCount: Number(h.goal_count),
      target: String(h.target ?? ""),
      completedDates: logMap.get(String(h.id)) ?? [],
    }))
  );
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Habit name is required" }, { status: 400 });

  const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "Health";
  const frequency = typeof body?.frequency === "string" && VALID_FREQUENCIES.has(body.frequency) ? body.frequency : "daily";
  const maxGoal = frequency === "per_week" ? 7 : frequency === "per_month" ? 31 : 365;
  const goalCount = frequency === "daily" ? 1 : Math.min(maxGoal, Math.max(1, Number(body?.goalCount) || 1));
  const target = typeof body?.target === "string" ? body.target.trim() : "";

  const sql = getSql();
  const [created] = await sql`
    INSERT INTO habits (user_id, name, category, frequency, goal_count, target)
    VALUES (${user.id}, ${name}, ${category}, ${frequency}, ${goalCount}, ${target})
    RETURNING id, name, category, frequency, goal_count, target
  `;

  return NextResponse.json(
    {
      id: String(created.id),
      name: String(created.name),
      category: String(created.category),
      frequency: String(created.frequency),
      goalCount: Number(created.goal_count),
      target: String(created.target ?? ""),
      completedDates: [],
    },
    { status: 201 }
  );
}
