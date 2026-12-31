import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const VALID_PRIORITIES = new Set(["low", "medium", "high", "urgent"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function mapTask(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    title: String(row.title),
    notes: String(row.description ?? ""),
    priority: String(row.priority ?? "medium"),
    status: String(row.status ?? "todo"),
    due: row.due_date ? String(row.due_date) : "",
    project: String(row.project ?? ""),
    completed: String(row.status) === "completed",
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const rows = await sql`
    SELECT id, title, description, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, project
    FROM tasks
    WHERE user_id = ${user.id}
    ORDER BY
      CASE WHEN status = 'completed' THEN 1 ELSE 0 END ASC,
      due_date ASC NULLS LAST,
      created_at DESC
  `;

  return NextResponse.json(rows.map(mapTask));
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) return NextResponse.json({ error: "Task title is required" }, { status: 400 });

  const priority =
    typeof body?.priority === "string" && VALID_PRIORITIES.has(body.priority)
      ? body.priority
      : "medium";
  const due =
    typeof body?.due === "string" && DATE_RE.test(body.due) ? body.due : null;
  const project = typeof body?.project === "string" ? body.project.trim() : "";
  const notes = typeof body?.notes === "string" ? body.notes : "";

  const sql = getSql();
  const [row] = await sql`
    INSERT INTO tasks (user_id, title, description, priority, status, due_date, project)
    VALUES (${user.id}, ${title}, ${notes}, ${priority}, 'todo', ${due}::date, ${project})
    RETURNING id, title, description, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, project
  `;

  return NextResponse.json(mapTask(row), { status: 201 });
}
