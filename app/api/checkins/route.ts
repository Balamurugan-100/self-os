import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  try {
    const rows = await sql`
      SELECT TO_CHAR(checkin_date, 'YYYY-MM-DD') AS date, energy, mood, win, tomorrow_priority
      FROM daily_checkins
      WHERE user_id = ${user.id}
      ORDER BY checkin_date DESC
      LIMIT 60
    `;
    return NextResponse.json(
      rows.map((r) => ({
        date: String(r.date),
        energy: Number(r.energy ?? 0),
        mood: String(r.mood ?? ""),
        win: String(r.win ?? ""),
        tomorrow: String(r.tomorrow_priority ?? ""),
      }))
    );
  } catch {
    // Gracefully return empty if migration 07 has not been applied yet
    return NextResponse.json([]);
  }
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const date = typeof body?.date === "string" && DATE_RE.test(body.date) ? body.date : new Date().toISOString().slice(0, 10);
  const energy = Math.max(0, Math.min(5, Math.round(Number(body?.energy) || 0)));
  const mood = typeof body?.mood === "string" ? body.mood.trim().slice(0, 40) : "";
  const win = typeof body?.win === "string" ? body.win.trim().slice(0, 500) : "";
  const tomorrow = typeof body?.tomorrow === "string" ? body.tomorrow.trim().slice(0, 500) : "";

  const sql = getSql();
  try {
    const [row] = await sql`
      INSERT INTO daily_checkins (user_id, checkin_date, energy, mood, win, tomorrow_priority)
      VALUES (${user.id}, ${date}::date, ${energy}, ${mood}, ${win}, ${tomorrow})
      ON CONFLICT (user_id, checkin_date) DO UPDATE SET
        energy = EXCLUDED.energy,
        mood = EXCLUDED.mood,
        win = EXCLUDED.win,
        tomorrow_priority = EXCLUDED.tomorrow_priority,
        updated_at = NOW()
      RETURNING TO_CHAR(checkin_date, 'YYYY-MM-DD') AS date, energy, mood, win, tomorrow_priority
    `;
    return NextResponse.json({
      date: String(row.date),
      energy: Number(row.energy ?? 0),
      mood: String(row.mood ?? ""),
      win: String(row.win ?? ""),
      tomorrow: String(row.tomorrow_priority ?? ""),
    });
  } catch {
    return NextResponse.json({ error: "Check-in sync unavailable (run db:migrate)" }, { status: 503 });
  }
}
