import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid entry id" }, { status: 400 });

  const sql = getSql();
  const rows = await sql`
    DELETE FROM time_entries WHERE id = ${id} AND user_id = ${user.id} RETURNING id
  `;
  if (rows.length === 0) return NextResponse.json({ error: "Time entry not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
