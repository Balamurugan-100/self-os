import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  try {
    const rows = await sql`
      SELECT id, title, time_hhmm, repeat_mode, enabled, TO_CHAR(last_fired_date, 'YYYY-MM-DD') AS last_fired_date
      FROM reminders
      WHERE user_id = ${user.id}
      ORDER BY time_hhmm ASC, created_at DESC
    `;
    return NextResponse.json(
      rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        time: String(r.time_hhmm),
        repeat: r.repeat_mode === "once" ? "once" : "daily",
        enabled: Boolean(r.enabled),
        lastFiredDate: r.last_fired_date ? String(r.last_fired_date) : undefined,
      }))
    );
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 255) : "";
  const time = typeof body?.time === "string" && TIME_RE.test(body.time) ? body.time : "09:00";
  const repeat = body?.repeat === "once" ? "once" : "daily";
  if (!title) return NextResponse.json({ error: "Reminder title is required" }, { status: 400 });

  const sql = getSql();
  try {
    const [row] = await sql`
      INSERT INTO reminders (user_id, title, time_hhmm, repeat_mode, enabled)
      VALUES (${user.id}, ${title}, ${time}, ${repeat}, TRUE)
      RETURNING id, title, time_hhmm, repeat_mode, enabled
    `;
    return NextResponse.json(
      {
        id: String(row.id),
        title: String(row.title),
        time: String(row.time_hhmm),
        repeat: row.repeat_mode === "once" ? "once" : "daily",
        enabled: Boolean(row.enabled),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Reminders sync unavailable (run db:migrate)" }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const id = String(body?.id ?? "");
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid reminder id" }, { status: 400 });

  const enabled = body?.enabled !== undefined ? Boolean(body.enabled) : true;
  const lastFiredDate =
    typeof body?.lastFiredDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.lastFiredDate)
      ? body.lastFiredDate
      : null;

  const sql = getSql();
  try {
    const [row] = await sql`
      UPDATE reminders
      SET enabled = ${enabled},
          last_fired_date = COALESCE(${lastFiredDate}::date, last_fired_date),
          updated_at = NOW()
      WHERE id = ${id} AND user_id = ${user.id}
      RETURNING id, title, time_hhmm, repeat_mode, enabled, TO_CHAR(last_fired_date, 'YYYY-MM-DD') AS last_fired_date
    `;
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({
      id: String(row.id),
      title: String(row.title),
      time: String(row.time_hhmm),
      repeat: row.repeat_mode === "once" ? "once" : "daily",
      enabled: Boolean(row.enabled),
      lastFiredDate: row.last_fired_date ? String(row.last_fired_date) : undefined,
    });
  } catch {
    return NextResponse.json({ error: "Reminders sync unavailable" }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid reminder id" }, { status: 400 });

  const sql = getSql();
  try {
    const rows = await sql`
      DELETE FROM reminders WHERE id = ${id} AND user_id = ${user.id} RETURNING id
    `;
    if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Reminders sync unavailable" }, { status: 503 });
  }
}
