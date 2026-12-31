import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const todayParam = request.nextUrl.searchParams.get("today");
  const todayKey =
    todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)
      ? todayParam
      : new Date().toISOString().slice(0, 10);

  const sql = getSql();
  const [
    tasks,
    timeRows,
    habits,
    todayHabitLogs,
    goals,
    learningTopics,
    learningBlocks,
    accounts,
    cash,
    cards,
    recurring,
    monthFinance,
  ] = await Promise.all([
    sql`
      SELECT id, title, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
      FROM tasks
      WHERE user_id = ${user.id} AND status <> 'completed'
      ORDER BY due_date ASC NULLS LAST, created_at DESC
    `,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN start_time::date = ${todayKey}::date THEN duration_minutes ELSE 0 END), 0) AS today_minutes,
        COALESCE(SUM(CASE WHEN start_time::date >= (${todayKey}::date - INTERVAL '6 days') THEN duration_minutes ELSE 0 END), 0) AS week_minutes
      FROM time_entries
      WHERE user_id = ${user.id}
    `,
    sql`SELECT id, name, category FROM habits WHERE user_id = ${user.id} ORDER BY created_at ASC`,
    sql`
      SELECT habit_id
      FROM habit_logs
      WHERE user_id = ${user.id} AND completed_date = ${todayKey}::date
    `,
    sql`
      SELECT id, title, category, horizon, target_value, current_value, unit, status
      FROM goals
      WHERE user_id = ${user.id}
      ORDER BY updated_at DESC
    `,
    sql`SELECT COUNT(*)::int AS count FROM learning_topics WHERE user_id = ${user.id}`,
    sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'learned')::int AS learned,
        COUNT(*) FILTER (WHERE status = 'learning')::int AS learning
      FROM learning_blocks
      WHERE user_id = ${user.id}
    `,
    sql`SELECT COALESCE(SUM(balance), 0) AS total FROM finance_accounts WHERE user_id = ${user.id}`,
    sql`SELECT COALESCE(SUM(balance), 0) AS total FROM finance_cash WHERE user_id = ${user.id}`,
    sql`SELECT COALESCE(SUM(balance), 0) AS total FROM finance_cards WHERE user_id = ${user.id}`,
    sql`SELECT COALESCE(SUM(amount), 0) AS total FROM finance_recurring WHERE user_id = ${user.id} AND active = TRUE`,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
      FROM finance
      WHERE user_id = ${user.id}
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date)
    `,
  ]);

  const dueToday = tasks.filter((t) => !t.due_date || String(t.due_date) <= todayKey);
  const overdue = tasks.filter((t) => t.due_date && String(t.due_date) < todayKey);

  const doneHabitIds = new Set(todayHabitLogs.map((l) => String(l.habit_id)));
  const habitsList = habits.map((h) => ({
    id: String(h.id),
    name: String(h.name),
    category: String(h.category),
    doneToday: doneHabitIds.has(String(h.id)),
  }));

  const nowGoals = goals
    .filter((g) => String(g.horizon ?? "short") === "short" && String(g.status) !== "achieved")
    .slice(0, 5)
    .map((g) => ({
      id: String(g.id),
      title: String(g.title),
      target: Number(g.target_value ?? 1) || 1,
      current: Number(g.current_value ?? 0),
      unit: String(g.unit ?? ""),
    }));

  const accountsTotal = Number(accounts[0]?.total ?? 0);
  const cashTotal = Number(cash[0]?.total ?? 0);
  const cardsDue = Number(cards[0]?.total ?? 0);
  const totalAssets = accountsTotal + cashTotal;
  const netWorth = totalAssets - cardsDue;

  return NextResponse.json({
    tasks: {
      openCount: tasks.length,
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      topDue: dueToday.slice(0, 5).map((t) => ({
        id: String(t.id),
        title: String(t.title),
        priority: String(t.priority ?? "medium"),
        due: t.due_date ? String(t.due_date) : "",
        overdue: Boolean(t.due_date && String(t.due_date) < todayKey),
      })),
    },
    focus: {
      todayMinutes: Number(timeRows[0]?.today_minutes ?? 0),
      weekMinutes: Number(timeRows[0]?.week_minutes ?? 0),
    },
    habits: {
      total: habitsList.length,
      doneToday: habitsList.filter((h) => h.doneToday).length,
      items: habitsList.slice(0, 6),
    },
    goals: {
      total: goals.length,
      achieved: goals.filter((g) => String(g.status) === "achieved").length,
      now: nowGoals,
    },
    learning: {
      topics: Number(learningTopics[0]?.count ?? 0),
      totalBlocks: Number(learningBlocks[0]?.total ?? 0),
      learnedBlocks: Number(learningBlocks[0]?.learned ?? 0),
      inProgressBlocks: Number(learningBlocks[0]?.learning ?? 0),
    },
    finance: {
      totalAssets,
      cardsDue,
      netWorth,
      monthlyRecurring: Number(recurring[0]?.total ?? 0),
      monthIncome: Number(monthFinance[0]?.income ?? 0),
      monthExpense: Number(monthFinance[0]?.expense ?? 0),
    },
  });
}
