import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_HORIZONS = new Set(["short", "long", "not_now"]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid goal id" }, { status: 400 });

  const sql = getSql();
  const [existing] = await sql`
    SELECT id, target_value, current_value, horizon
    FROM goals
    WHERE id = ${id} AND user_id = ${user.id}
  `;
  if (!existing) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

  const body = await request.json();
  const target = Number(existing.target_value ?? 1) || 1;
  const current =
    body?.current !== undefined
      ? Math.max(0, Math.min(target, Number(body.current) || 0))
      : Number(existing.current_value ?? 0);
  const horizon =
    typeof body?.horizon === "string" && VALID_HORIZONS.has(body.horizon)
      ? body.horizon
      : String(existing.horizon ?? "short");
  const progress = Math.min(100, Math.round((current / target) * 100));
  const status = current >= target ? "achieved" : "active";

  const [row] = await sql`
    UPDATE goals
    SET current_value = ${current},
        horizon = ${horizon},
        progress_percentage = ${progress},
        status = ${status},
        updated_at = NOW()
    WHERE id = ${id} AND user_id = ${user.id}
    RETURNING id, title, category, horizon, target_value, current_value, unit, status
  `;

  return NextResponse.json({
    id: String(row.id),
    title: String(row.title),
    category: String(row.category ?? "Personal"),
    horizon: String(row.horizon ?? "short"),
    target: Number(row.target_value ?? 1),
    current: Number(row.current_value ?? 0),
    unit: String(row.unit ?? ""),
    status: String(row.status ?? "active"),
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid goal id" }, { status: 400 });

  const sql = getSql();
  const rows = await sql`
    DELETE FROM goals
    WHERE id = ${id} AND user_id = ${user.id}
    RETURNING id
  `;
  if (rows.length === 0) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
