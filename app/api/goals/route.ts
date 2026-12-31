import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const VALID_HORIZONS = new Set(["short", "long", "not_now"]);

function mapGoal(row: Record<string, unknown>) {
  const target = Number(row.target_value ?? 1) || 1;
  const current = Number(row.current_value ?? 0);
  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.category ?? "Personal"),
    horizon: String(row.horizon ?? "short"),
    target,
    current,
    unit: String(row.unit ?? ""),
    status: String(row.status ?? "active"),
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const rows = await sql`
    SELECT id, title, category, horizon, target_value, current_value, unit, status
    FROM goals
    WHERE user_id = ${user.id}
    ORDER BY created_at DESC
  `;

  return NextResponse.json(rows.map(mapGoal));
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const target = Number(body?.target);
  if (!title || !(target > 0)) {
    return NextResponse.json({ error: "Title and positive target are required" }, { status: 400 });
  }

  const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "Personal";
  const horizon = typeof body?.horizon === "string" && VALID_HORIZONS.has(body.horizon) ? body.horizon : "short";
  const unit = typeof body?.unit === "string" ? body.unit.trim() : "";

  const sql = getSql();
  const [row] = await sql`
    INSERT INTO goals (user_id, title, category, horizon, target_value, current_value, unit, status, progress_percentage)
    VALUES (${user.id}, ${title}, ${category}, ${horizon}, ${target}, 0, ${unit}, 'active', 0)
    RETURNING id, title, category, horizon, target_value, current_value, unit, status
  `;

  return NextResponse.json(mapGoal(row), { status: 201 });
}
