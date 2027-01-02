import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const todayParam = request.nextUrl.searchParams.get("today");
  const todayKey =
    todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)
      ? todayParam
      : new Date().toISOString().slice(0, 10);

  const sql = getSql();
  const [budgetRows, spendRows] = await Promise.all([
    sql`
      SELECT id, name, category, allocated_amount, period
      FROM budgets
      WHERE user_id = ${user.id}
      ORDER BY category ASC, created_at ASC
    `,
    sql`
      SELECT LOWER(category) AS cat, COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date)
      GROUP BY LOWER(category)
    `,
  ]);

  const spendMap = new Map<string, number>();
  for (const r of spendRows) {
    spendMap.set(String(r.cat), Number(r.total ?? 0));
  }

  return NextResponse.json(
    budgetRows.map((b) => {
      const category = String(b.category);
      const allocated = Number(b.allocated_amount ?? 0);
      const spent = spendMap.get(category.toLowerCase()) ?? 0;
      const pct = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
      return {
        id: String(b.id),
        name: String(b.name),
        category,
        allocated,
        spent,
        remaining: Math.max(0, allocated - spent),
        pct,
        period: String(b.period ?? "monthly"),
      };
    })
  );
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const category = typeof body?.category === "string" ? body.category.trim() : "";
  const allocated = Number(body?.allocated);
  const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim() : `${category} Budget`;
  if (!category || !(allocated > 0)) {
    return NextResponse.json({ error: "Category and positive amount are required" }, { status: 400 });
  }

  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

  const sql = getSql();
  const [row] = await sql`
    INSERT INTO budgets (user_id, name, category, allocated_amount, spent_amount, period, start_date, end_date)
    VALUES (${user.id}, ${name}, ${category}, ${allocated}, 0, 'monthly', ${start.toISOString()}, ${end.toISOString()})
    RETURNING id, name, category, allocated_amount, period
  `;

  return NextResponse.json(
    {
      id: String(row.id),
      name: String(row.name),
      category: String(row.category),
      allocated: Number(row.allocated_amount),
      spent: 0,
      remaining: Number(row.allocated_amount),
      pct: 0,
      period: String(row.period),
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid budget id" }, { status: 400 });

  const sql = getSql();
  const rows = await sql`DELETE FROM budgets WHERE id = ${id} AND user_id = ${user.id} RETURNING id`;
  if (rows.length === 0) return NextResponse.json({ error: "Budget not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
