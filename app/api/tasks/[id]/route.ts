import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PRIORITIES = new Set(["low", "medium", "high", "urgent"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid task id" }, { status: 400 });

  const sql = getSql();
  const [existing] = await sql`
    SELECT id, title, description, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, project
    FROM tasks
    WHERE id = ${id} AND user_id = ${user.id}
  `;
  if (!existing) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  const body = await request.json();
  const completed =
    body?.completed !== undefined
      ? Boolean(body.completed)
      : String(existing.status) === "completed";
  const status = completed ? "completed" : "todo";
  const completedAt = completed ? new Date().toISOString() : null;
  const priority =
    typeof body?.priority === "string" && VALID_PRIORITIES.has(body.priority)
      ? body.priority
      : String(existing.priority ?? "medium");
  const title =
    typeof body?.title === "string" && body.title.trim()
      ? body.title.trim()
      : String(existing.title);
  const notes =
    typeof body?.notes === "string"
      ? body.notes
      : String(existing.description ?? "");
  const due =
    body?.due === ""
      ? null
      : typeof body?.due === "string" && DATE_RE.test(body.due)
        ? body.due
        : (existing.due_date ? String(existing.due_date) : null);

  const [row] = await sql`
    UPDATE tasks
    SET title = ${title},
        description = ${notes},
        priority = ${priority},
        status = ${status},
        due_date = ${due}::date,
        completed_at = ${completedAt},
        updated_at = NOW()
    WHERE id = ${id} AND user_id = ${user.id}
    RETURNING id, title, description, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, project
  `;

  return NextResponse.json({
    id: String(row.id),
    title: String(row.title),
    notes: String(row.description ?? ""),
    priority: String(row.priority ?? "medium"),
    status: String(row.status ?? "todo"),
    due: row.due_date ? String(row.due_date) : "",
    project: String(row.project ?? ""),
    completed: String(row.status) === "completed",
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid task id" }, { status: 400 });

  const sql = getSql();
  const rows = await sql`
    DELETE FROM tasks WHERE id = ${id} AND user_id = ${user.id} RETURNING id
  `;
  if (rows.length === 0) return NextResponse.json({ error: "Task not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
