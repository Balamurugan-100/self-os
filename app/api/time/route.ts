import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

function mapEntry(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.category ?? "work"),
    startTime: row.start_time ? new Date(String(row.start_time)).toISOString() : "",
    endTime: row.end_time ? new Date(String(row.end_time)).toISOString() : "",
    durationMinutes: Number(row.duration_minutes ?? 0),
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const rows = await sql`
    SELECT id, title, category, start_time, end_time, duration_minutes
    FROM time_entries
    WHERE user_id = ${user.id}
    ORDER BY start_time DESC
    LIMIT 100
  `;

  return NextResponse.json(rows.map(mapEntry));
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim() : "Focus session";
  const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "work";
  const durationMinutes = Math.max(1, Math.round(Number(body?.durationMinutes) || 0));

  const endDate = body?.endTime ? new Date(String(body.endTime)) : new Date();
  const startDate = body?.startTime
    ? new Date(String(body.startTime))
    : new Date(endDate.getTime() - durationMinutes * 60000);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return NextResponse.json({ error: "Invalid start/end time" }, { status: 400 });
  }

  const sql = getSql();
  const [row] = await sql`
    INSERT INTO time_entries (user_id, title, category, start_time, end_time, duration_minutes)
    VALUES (${user.id}, ${title}, ${category}, ${startDate.toISOString()}, ${endDate.toISOString()}, ${durationMinutes})
    RETURNING id, title, category, start_time, end_time, duration_minutes
  `;

  return NextResponse.json(mapEntry(row), { status: 201 });
}
