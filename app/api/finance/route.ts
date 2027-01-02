import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const historyId = request.nextUrl.searchParams.get("history");
  if (historyId) {
    const kind = request.nextUrl.searchParams.get("accountKind");
    if (!UUID_RE.test(historyId) || !["account","cash"].includes(kind ?? "")) return NextResponse.json({error:"Invalid account"},{status:400});
    const [history, activity] = await Promise.all([
      sql`SELECT id, recorded_balance, actual_balance, adjustment, reconciled_at FROM finance_reconciliations WHERE user_id=${user.id} AND account_id=${historyId}::uuid AND account_kind=${kind} ORDER BY reconciled_at DESC`,
      sql`SELECT id,type,category,amount,description,date FROM finance WHERE user_id=${user.id} AND ((balance_source_id=${historyId}::uuid AND balance_source_kind=${kind}) OR (transfer_from=${historyId}::uuid AND transfer_from_kind=${kind}) OR (transfer_to=${historyId}::uuid AND transfer_to_kind=${kind})) ORDER BY date DESC,created_at DESC LIMIT 100`
    ]);
    return NextResponse.json({history,activity});
  }
  const [accounts, cash, cards, recurring, transactions, presets] = await Promise.all([
    sql`SELECT id, name, type, balance FROM finance_accounts WHERE user_id = ${user.id} ORDER BY created_at ASC`,
    sql`SELECT id, name, balance FROM finance_cash WHERE user_id = ${user.id} ORDER BY created_at ASC`,
    sql`SELECT id, name, balance, last4 FROM finance_cards WHERE user_id = ${user.id} ORDER BY created_at ASC`,
    sql`SELECT id, name, category, amount, due_day, active FROM finance_recurring WHERE user_id = ${user.id} ORDER BY due_day ASC, created_at ASC`,
    sql`SELECT id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats FROM finance WHERE user_id = ${user.id} ORDER BY date DESC, created_at DESC`,
    sql`SELECT id, label, type, category, amount, source FROM finance_presets WHERE user_id = ${user.id} ORDER BY created_at ASC`,
  ]);

  return NextResponse.json({
    accounts: accounts.map((a) => ({ id: String(a.id), name: String(a.name), type: String(a.type), balance: Number(a.balance) })),
    cash: cash.map((c) => ({ id: String(c.id), name: String(c.name), balance: Number(c.balance) })),
    cards: cards.map((c) => ({ id: String(c.id), name: String(c.name), balance: Number(c.balance), last4: c.last4 ? String(c.last4) : undefined })),
    recurring: recurring.map((r) => ({ id: String(r.id), name: String(r.name), category: String(r.category), amount: Number(r.amount), dueDay: Number(r.due_day), active: Boolean(r.active) })),
    transactions: transactions.map((t) => ({ id: String(t.id), type: String(t.type), category: String(t.category), amount: Number(t.amount), source: String(t.source ?? ""), description: String(t.description ?? ""), date: t.date_key ? String(t.date_key) : "", excludeFromStats: Boolean(t.exclude_from_stats) })),
    presets: presets.map((p) => ({ id: String(p.id), label: String(p.label), type: String(p.type), category: String(p.category), amount: Number(p.amount), source: String(p.source ?? "") })),
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const kind = String(body?.kind ?? "");
  const sql = getSql();

  if (kind === "reconcile") {
    const { id, accountKind, expected, actual, entries, adjust, requestId } = body;
    const money = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 9999999999.99 && Math.abs(n*100-Math.round(n*100)) < 0.0001;
    if (!UUID_RE.test(String(id)) || !UUID_RE.test(String(requestId)) || !["account","cash"].includes(accountKind) || !money(expected) || !money(actual) || !Array.isArray(entries) || entries.length > 100 || typeof adjust !== "boolean" || entries.some(e => !e || !money(e.amount) || e.amount <= 0 || !["income","expense"].includes(e.type) || typeof e.category !== "string" || typeof e.note !== "string")) return NextResponse.json({error:"Invalid reconciliation"}, {status:400});
    try {
      await sql`SELECT reconcile_finance(${user.id}, ${id}::uuid, ${accountKind}, ${expected}, ${actual}, ${JSON.stringify(entries)}::jsonb, ${adjust}, ${requestId}::uuid)`;
      return NextResponse.json({ok:true});
    } catch { return NextResponse.json({error:"Reconciliation failed. Refresh balances and try again."},{status:409}); }
  }
  if (kind === "account") {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const type = body?.type === "investment" ? "investment" : "bank";
    const balance = Number(body?.balance);
    if (!name || Number.isNaN(balance)) return NextResponse.json({ error: "Invalid account data" }, { status: 400 });
    const [row] = await sql`
      INSERT INTO finance_accounts (user_id, name, type, balance)
      VALUES (${user.id}, ${name}, ${type}, ${balance})
      RETURNING id, name, type, balance
    `;
    return NextResponse.json({ id: String(row.id), name: String(row.name), type: String(row.type), balance: Number(row.balance) }, { status: 201 });
  }

  if (kind === "cash") {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const balance = Number(body?.balance);
    if (!name || Number.isNaN(balance)) return NextResponse.json({ error: "Invalid cash data" }, { status: 400 });
    const [row] = await sql`
      INSERT INTO finance_cash (user_id, name, balance)
      VALUES (${user.id}, ${name}, ${balance})
      RETURNING id, name, balance
    `;
    return NextResponse.json({ id: String(row.id), name: String(row.name), balance: Number(row.balance) }, { status: 201 });
  }

  if (kind === "card") {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const balance = Number(body?.balance);
    const last4 = typeof body?.last4 === "string" && body.last4.trim() ? body.last4.trim().slice(-4) : null;
    if (!name || Number.isNaN(balance)) return NextResponse.json({ error: "Invalid card data" }, { status: 400 });
    const [row] = await sql`
      INSERT INTO finance_cards (user_id, name, balance, last4)
      VALUES (${user.id}, ${name}, ${balance}, ${last4})
      RETURNING id, name, balance, last4
    `;
    return NextResponse.json({ id: String(row.id), name: String(row.name), balance: Number(row.balance), last4: row.last4 ? String(row.last4) : undefined }, { status: 201 });
  }

  if (kind === "recurring") {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "Other";
    const amount = Number(body?.amount);
    const dueDay = Math.min(31, Math.max(1, Number(body?.dueDay) || 1));
    if (!name || !(amount > 0)) return NextResponse.json({ error: "Invalid recurring item" }, { status: 400 });
    const [row] = await sql`
      INSERT INTO finance_recurring (user_id, name, category, amount, due_day, active)
      VALUES (${user.id}, ${name}, ${category}, ${amount}, ${dueDay}, TRUE)
      RETURNING id, name, category, amount, due_day, active
    `;
    return NextResponse.json({ id: String(row.id), name: String(row.name), category: String(row.category), amount: Number(row.amount), dueDay: Number(row.due_day), active: Boolean(row.active) }, { status: 201 });
  }

  if (kind === "transfer") {
    const from = String(body?.from ?? "").split(":");
    const to = String(body?.to ?? "").split(":");
    const amount = Number(body?.amount);
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (from.length !== 2 || to.length !== 2 || !["account", "cash"].includes(from[0]) ||
        !["account", "cash"].includes(to[0]) || !UUID_RE.test(from[1]) || !UUID_RE.test(to[1]) ||
        from.join(":") === to.join(":") || !Number.isFinite(amount) || amount < 0.01 ||
        amount > 9999999999.99 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.0001) {
      return NextResponse.json({ error: "Invalid transfer" }, { status: 400 });
    }
    try {
      const [row] = await sql`
        INSERT INTO finance (user_id, type, category, amount, source, description, transfer_from, transfer_to, transfer_from_kind, transfer_to_kind)
        VALUES (${user.id}, 'transfer', 'Transfer', ${amount}, '', ${description}, ${from[1]}, ${to[1]}, ${from[0]}, ${to[0]})
        RETURNING id, type, category, amount, source, description
      `;
      return NextResponse.json({ id: String(row.id), type: "transfer", category: "Transfer", amount: Number(row.amount), source: String(row.source), description }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Could not transfer between these accounts" }, { status: 400 });
    }
  }

  if (kind === "transaction") {
    const type = body?.type === "income" ? "income" : "expense";
    const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "Other";
    const amount = Number(body?.amount);
    const source = typeof body?.source === "string" ? body.source.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const dateKey = typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
    if (!(amount > 0)) return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    const [row] = dateKey
      ? await sql`
          INSERT INTO finance (user_id, type, category, amount, source, description, date, exclude_from_stats)
          VALUES (${user.id}, ${type}, ${category}, ${amount}, ${source}, ${description}, (${dateKey}::date + TIME '12:00:00') AT TIME ZONE 'UTC', ${type === "expense" && body?.excludeFromStats === true})
          RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
        `
      : await sql`
          INSERT INTO finance (user_id, type, category, amount, source, description, exclude_from_stats)
          VALUES (${user.id}, ${type}, ${category}, ${amount}, ${source}, ${description}, ${type === "expense" && body?.excludeFromStats === true})
          RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
        `;
    return NextResponse.json({ id: String(row.id), type: String(row.type), category: String(row.category), amount: Number(row.amount), source: String(row.source ?? ""), description: String(row.description ?? ""), date: row.date_key ? String(row.date_key) : "", excludeFromStats: Boolean(row.exclude_from_stats) }, { status: 201 });
  }

  if (kind === "preset") {
    const label = typeof body?.label === "string" ? body.label.trim() : "";
    const type = body?.type === "income" ? "income" : "expense";
    const category = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : "Other";
    const amount = Number(body?.amount);
    const source = typeof body?.source === "string" ? body.source.trim() : "";
    if (!label || !(amount > 0)) return NextResponse.json({ error: "Invalid preset data" }, { status: 400 });
    const [row] = await sql`
      INSERT INTO finance_presets (user_id, label, type, category, amount, source)
      VALUES (${user.id}, ${label}, ${type}, ${category}, ${amount}, ${source})
      RETURNING id, label, type, category, amount, source
    `;
    return NextResponse.json({ id: String(row.id), label: String(row.label), type: String(row.type), category: String(row.category), amount: Number(row.amount), source: String(row.source ?? "") }, { status: 201 });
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

  if (kind === "transaction") {
    const [existing] = await sql`
      SELECT id, type, category, amount, source, description, date, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats, created_at
      FROM finance
      WHERE id = ${id} AND user_id = ${user.id}
    `;
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const existingType = String(existing.type);
    const nextDescription = typeof body?.description === "string" ? body.description.trim() : String(existing.description ?? "");
    const nextDateKey =
      typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
        ? body.date
        : existing.date_key
          ? String(existing.date_key)
          : null;

    if (existingType === "transfer") {
      const [row] = nextDateKey
        ? await sql`
            UPDATE finance
            SET description = ${nextDescription},
                date = (${nextDateKey}::date + TIME '12:00:00') AT TIME ZONE 'UTC',
                updated_at = NOW()
            WHERE id = ${id} AND user_id = ${user.id}
            RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
          `
        : await sql`
            UPDATE finance
            SET description = ${nextDescription}, updated_at = NOW()
            WHERE id = ${id} AND user_id = ${user.id}
            RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
          `;
      return NextResponse.json({
        id: String(row.id),
        type: String(row.type),
        category: String(row.category),
        amount: Number(row.amount),
        source: String(row.source ?? ""),
        description: String(row.description ?? ""),
        date: row.date_key ? String(row.date_key) : "",
        excludeFromStats: Boolean(row.exclude_from_stats),
      });
    }

    const nextType = body?.type === "income" ? "income" : body?.type === "expense" ? "expense" : existingType;
    const nextCategory = typeof body?.category === "string" && body.category.trim() ? body.category.trim() : String(existing.category);
    const nextAmount = body?.amount !== undefined ? Number(body.amount) : Number(existing.amount);
    if (!Number.isFinite(nextAmount) || nextAmount <= 0 || nextAmount > 9999999999.99) {
      return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    }
    const nextSource = typeof body?.source === "string" ? body.source.trim() : String(existing.source ?? "");
    const nextExclude =
      nextType === "expense"
        ? typeof body?.excludeFromStats === "boolean"
          ? body.excludeFromStats
          : Boolean(existing.exclude_from_stats)
        : false;

    const balanceChanged =
      nextType !== existingType ||
      Math.abs(nextAmount - Number(existing.amount)) > 0.0001 ||
      nextSource !== String(existing.source ?? "");

    if (!balanceChanged) {
      const [row] = nextDateKey
        ? await sql`
            UPDATE finance
            SET category = ${nextCategory},
                description = ${nextDescription},
                date = (${nextDateKey}::date + TIME '12:00:00') AT TIME ZONE 'UTC',
                exclude_from_stats = ${nextExclude},
                updated_at = NOW()
            WHERE id = ${id} AND user_id = ${user.id}
            RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
          `
        : await sql`
            UPDATE finance
            SET category = ${nextCategory},
                description = ${nextDescription},
                exclude_from_stats = ${nextExclude},
                updated_at = NOW()
            WHERE id = ${id} AND user_id = ${user.id}
            RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
          `;
      return NextResponse.json({
        id: String(row.id),
        type: String(row.type),
        category: String(row.category),
        amount: Number(row.amount),
        source: String(row.source ?? ""),
        description: String(row.description ?? ""),
        date: row.date_key ? String(row.date_key) : "",
        excludeFromStats: Boolean(row.exclude_from_stats),
      });
    }

    // Balance-affecting update: atomically DELETE + INSERT with same UUID so BEFORE DELETE / BEFORE INSERT triggers resync account balances
    try {
      const dateValue = nextDateKey ? `${nextDateKey}T12:00:00.000Z` : new Date(String(existing.date)).toISOString();
      const createdAtValue = existing.created_at ? new Date(String(existing.created_at)).toISOString() : dateValue;
      const [, inserted] = await sql.transaction([
        sql`DELETE FROM finance WHERE id = ${id} AND user_id = ${user.id}`,
        sql`
          INSERT INTO finance (id, user_id, type, category, amount, source, description, date, exclude_from_stats, created_at, updated_at)
          VALUES (${id}::uuid, ${user.id}, ${nextType}, ${nextCategory}, ${nextAmount}, ${nextSource}, ${nextDescription}, ${dateValue}::timestamptz, ${nextExclude}, ${createdAtValue}::timestamptz, NOW())
          RETURNING id, type, category, amount, source, description, TO_CHAR(date, 'YYYY-MM-DD') AS date_key, exclude_from_stats
        `,
      ]);
      const row = inserted[0];
      return NextResponse.json({
        id: String(row.id),
        type: String(row.type),
        category: String(row.category),
        amount: Number(row.amount),
        source: String(row.source ?? ""),
        description: String(row.description ?? ""),
        date: row.date_key ? String(row.date_key) : "",
        excludeFromStats: Boolean(row.exclude_from_stats),
      });
    } catch {
      return NextResponse.json({ error: "Could not update transaction balance. Check the selected account." }, { status: 400 });
    }
  }

  if (kind === "account" || kind === "cash" || kind === "card") {
    const balance = Number(body?.balance);
    if (Number.isNaN(balance)) return NextResponse.json({ error: "Invalid balance" }, { status: 400 });

    const rows =
      kind === "account"
        ? await sql`UPDATE finance_accounts SET balance = ${balance}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id} RETURNING id, balance`
        : kind === "cash"
          ? await sql`UPDATE finance_cash SET balance = ${balance}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id} RETURNING id, balance`
          : await sql`UPDATE finance_cards SET balance = ${balance}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id} RETURNING id, balance`;

    if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ id: String(rows[0].id), balance: Number(rows[0].balance) });
  }

  if (kind === "recurring") {
    const active = Boolean(body?.active);
    const rows = await sql`
      UPDATE finance_recurring SET active = ${active}, updated_at = NOW()
      WHERE id = ${id} AND user_id = ${user.id}
      RETURNING id, active
    `;
    if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ id: String(rows[0].id), active: Boolean(rows[0].active) });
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
    kind === "account"
      ? await sql`DELETE FROM finance_accounts WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
      : kind === "cash"
        ? await sql`DELETE FROM finance_cash WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
        : kind === "card"
          ? await sql`DELETE FROM finance_cards WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
          : kind === "recurring"
            ? await sql`DELETE FROM finance_recurring WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
            : kind === "transaction"
              ? await sql`DELETE FROM finance WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
              : kind === "preset"
                ? await sql`DELETE FROM finance_presets WHERE id = ${id} AND user_id = ${user.id} RETURNING id`
                : null;

  if (!rows) return NextResponse.json({ error: "Unknown kind" }, { status: 400 });
  if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
