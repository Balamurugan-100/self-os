import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid habit id" }, { status: 400 });

  const body = await request.json();
  const date = typeof body?.date === "string" ? body.date : "";
  if (!DATE_RE.test(date)) return NextResponse.json({ error: "Invalid date (expected YYYY-MM-DD)" }, { status: 400 });

  const sql = getSql();
  const [habit] = await sql`SELECT id FROM habits WHERE id = ${id} AND user_id = ${user.id}`;
  if (!habit) return NextResponse.json({ error: "Habit not found" }, { status: 404 });

  const deleted = await sql`
    DELETE FROM habit_logs
    WHERE habit_id = ${id} AND user_id = ${user.id} AND completed_date = ${date}::date
    RETURNING id
  `;

  if (deleted.length === 0) {
    await sql`
      INSERT INTO habit_logs (habit_id, user_id, completed_date)
      VALUES (${id}, ${user.id}, ${date}::date)
      ON CONFLICT (habit_id, completed_date) DO NOTHING
    `;
  }

  const logs = await sql`
    SELECT TO_CHAR(completed_date, 'YYYY-MM-DD') AS completed_date
    FROM habit_logs
    WHERE habit_id = ${id} AND user_id = ${user.id}
  `;

  return NextResponse.json({
    completedDates: logs.map((l) => String(l.completed_date)),
  });
}
