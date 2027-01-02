import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set(["to_learn", "learning", "learned"]);

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const [topics, blocks] = await Promise.all([
    sql`
      SELECT id, title, description, created_at
      FROM learning_topics
      WHERE user_id = ${user.id}
      ORDER BY created_at DESC
    `,
    sql`
      SELECT id, topic_id, title, description, status, notes, resource_url, updated_at
      FROM learning_blocks
      WHERE user_id = ${user.id}
      ORDER BY created_at ASC
    `,
  ]);

  const blockMap = new Map<string, Array<Record<string, unknown>>>();
  for (const b of blocks) {
    const topicId = String(b.topic_id);
    const list = blockMap.get(topicId) ?? [];
    list.push({
      id: String(b.id),
      topicId,
      title: String(b.title),
      description: String(b.description ?? ""),
      status: String(b.status),
      notes: String(b.notes ?? ""),
      resourceUrl: String(b.resource_url ?? ""),
      updatedAt: b.updated_at ? new Date(String(b.updated_at)).toISOString() : "",
    });
    blockMap.set(topicId, list);
  }

  return NextResponse.json(
    topics.map((t) => ({
      id: String(t.id),
      title: String(t.title),
      description: String(t.description ?? ""),
      blocks: blockMap.get(String(t.id)) ?? [],
    }))
  );
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const kind = String(body?.kind ?? "");
  const sql = getSql();

  if (kind === "topic") {
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (!title) return NextResponse.json({ error: "Topic title is required" }, { status: 400 });

    const [row] = await sql`
      INSERT INTO learning_topics (user_id, title, description)
      VALUES (${user.id}, ${title}, ${description})
      RETURNING id, title, description
    `;
    return NextResponse.json(
      { id: String(row.id), title: String(row.title), description: String(row.description ?? ""), blocks: [] },
      { status: 201 }
    );
  }

  if (kind === "block") {
    const topicId = String(body?.topicId ?? "");
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!UUID_RE.test(topicId) || !title) {
      return NextResponse.json({ error: "Valid topicId and block title are required" }, { status: 400 });
    }
    const [topic] = await sql`SELECT id FROM learning_topics WHERE id = ${topicId} AND user_id = ${user.id}`;
    if (!topic) return NextResponse.json({ error: "Topic not found" }, { status: 404 });

    const status = typeof body?.status === "string" && VALID_STATUSES.has(body.status) ? body.status : "to_learn";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const notes = typeof body?.notes === "string" ? body.notes : "";
    const resourceUrl = typeof body?.resourceUrl === "string" ? body.resourceUrl.trim() : "";

    const [row] = await sql`
      INSERT INTO learning_blocks (topic_id, user_id, title, description, status, notes, resource_url)
      VALUES (${topicId}, ${user.id}, ${title}, ${description}, ${status}, ${notes}, ${resourceUrl})
      RETURNING id, topic_id, title, description, status, notes, resource_url, updated_at
    `;
    return NextResponse.json(
      {
        id: String(row.id),
        topicId: String(row.topic_id),
        title: String(row.title),
        description: String(row.description ?? ""),
        status: String(row.status),
        notes: String(row.notes ?? ""),
        resourceUrl: String(row.resource_url ?? ""),
        updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : "",
      },
      { status: 201 }
    );
  }

  return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
}

export async function PATCH(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const kind = String(body?.kind ?? "");
  const id = String(body?.id ?? "");
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const sql = getSql();

  if (kind === "block") {
    const [existing] = await sql`
      SELECT id, title, description, status, notes, resource_url
      FROM learning_blocks
      WHERE id = ${id} AND user_id = ${user.id}
    `;
    if (!existing) return NextResponse.json({ error: "Block not found" }, { status: 404 });

    const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim() : String(existing.title);
    const description = typeof body?.description === "string" ? body.description.trim() : String(existing.description ?? "");
    const status = typeof body?.status === "string" && VALID_STATUSES.has(body.status) ? body.status : String(existing.status);
    const notes = typeof body?.notes === "string" ? body.notes : String(existing.notes ?? "");
    const resourceUrl = typeof body?.resourceUrl === "string" ? body.resourceUrl.trim() : String(existing.resource_url ?? "");

    const [row] = await sql`
      UPDATE learning_blocks
      SET title = ${title}, description = ${description}, status = ${status}, notes = ${notes}, resource_url = ${resourceUrl}, updated_at = NOW()
      WHERE id = ${id} AND user_id = ${user.id}
      RETURNING id, topic_id, title, description, status, notes, resource_url, updated_at
    `;

    return NextResponse.json({
      id: String(row.id),
      topicId: String(row.topic_id),
      title: String(row.title),
      description: String(row.description ?? ""),
      status: String(row.status),
      notes: String(row.notes ?? ""),
      resourceUrl: String(row.resource_url ?? ""),
      updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : "",
    });
  }

  if (kind === "topic") {
    const [existing] = await sql`
      SELECT id, title, description FROM learning_topics WHERE id = ${id} AND user_id = ${user.id}
    `;
    if (!existing) return NextResponse.json({ error: "Topic not found" }, { status: 404 });

    const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim() : String(existing.title);
    const description = typeof body?.description === "string" ? body.description.trim() : String(existing.description ?? "");

    const [row] = await sql`
      UPDATE learning_topics
      SET title = ${title}, description = ${description}, updated_at = NOW()
      WHERE id = ${id} AND user_id = ${user.id}
      RETURNING id, title, description
    `;
    return NextResponse.json({ id: String(row.id), title: String(row.title), description: String(row.description ?? "") });
  }

  return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
}

export async function DELETE(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const kind = request.nextUrl.searchParams.get("kind") ?? "";
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const sql = getSql();
  const rows =
    kind === "topic"
      ? await sql`DELETE FROM learning_topics WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
      : kind === "block"
        ? await sql`DELETE FROM learning_blocks WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
        : null;

  if (!rows) return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
  if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
