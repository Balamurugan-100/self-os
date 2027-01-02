import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function pctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const todayParam = request.nextUrl.searchParams.get("today");
  const todayKey =
    todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)
      ? todayParam
      : new Date().toISOString().slice(0, 10);

  const thisWeekStart = addDays(todayKey, -6);
  const prevWeekStart = addDays(todayKey, -13);
  const prevWeekEnd = addDays(todayKey, -7);

  const sql = getSql();
  const [
    focusRows,
    taskDoneRows,
    overdueTasks,
    habitTotalRows,
    habitLogRows,
    financeRows,
    topCatRows,
    checkinRows,
  ] = await Promise.all([
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN start_time::date >= ${thisWeekStart}::date AND start_time::date <= ${todayKey}::date THEN duration_minutes ELSE 0 END), 0)::int AS this_week,
        COALESCE(SUM(CASE WHEN start_time::date >= ${prevWeekStart}::date AND start_time::date <= ${prevWeekEnd}::date THEN duration_minutes ELSE 0 END), 0)::int AS prev_week
      FROM time_entries
      WHERE user_id = ${user.id}
    `,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE completed_at::date >= ${thisWeekStart}::date AND completed_at::date <= ${todayKey}::date)::int AS this_week,
        COUNT(*) FILTER (WHERE completed_at::date >= ${prevWeekStart}::date AND completed_at::date <= ${prevWeekEnd}::date)::int AS prev_week
      FROM tasks
      WHERE user_id = ${user.id} AND status = 'completed'
    `,
    sql`
      SELECT id, title, priority, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
      FROM tasks
      WHERE user_id = ${user.id}
        AND status <> 'completed'
        AND due_date IS NOT NULL
        AND due_date::date < ${todayKey}::date
      ORDER BY due_date ASC
      LIMIT 20
    `,
    sql`SELECT COUNT(*)::int AS count FROM habits WHERE user_id = ${user.id}`,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE completed_date >= ${thisWeekStart}::date AND completed_date <= ${todayKey}::date)::int AS this_week,
        COUNT(*) FILTER (WHERE completed_date >= ${prevWeekStart}::date AND completed_date <= ${prevWeekEnd}::date)::int AS prev_week
      FROM habit_logs
      WHERE user_id = ${user.id}
    `,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'expense' AND NOT exclude_from_stats AND date::date >= ${thisWeekStart}::date AND date::date <= ${todayKey}::date THEN amount ELSE 0 END), 0) AS expense_this,
        COALESCE(SUM(CASE WHEN type = 'expense' AND NOT exclude_from_stats AND date::date >= ${prevWeekStart}::date AND date::date <= ${prevWeekEnd}::date THEN amount ELSE 0 END), 0) AS expense_prev,
        COALESCE(SUM(CASE WHEN type = 'income' AND date::date >= ${thisWeekStart}::date AND date::date <= ${todayKey}::date THEN amount ELSE 0 END), 0) AS income_this
      FROM finance
      WHERE user_id = ${user.id}
    `,
    sql`
      SELECT category, COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date::date >= ${thisWeekStart}::date
        AND date::date <= ${todayKey}::date
      GROUP BY category
      ORDER BY total DESC
      LIMIT 4
    `,
    sql`
      SELECT TO_CHAR(checkin_date, 'YYYY-MM-DD') AS date, energy, mood, win
      FROM daily_checkins
      WHERE user_id = ${user.id}
        AND checkin_date >= ${thisWeekStart}::date
        AND checkin_date <= ${todayKey}::date
      ORDER BY checkin_date ASC
    `.catch(() => []),
  ]);

  const focusThis = Number(focusRows[0]?.this_week ?? 0);
  const focusPrev = Number(focusRows[0]?.prev_week ?? 0);
  const tasksThis = Number(taskDoneRows[0]?.this_week ?? 0);
  const tasksPrev = Number(taskDoneRows[0]?.prev_week ?? 0);
  const habitsTotal = Number(habitTotalRows[0]?.count ?? 0);
  const habitHitsThis = Number(habitLogRows[0]?.this_week ?? 0);
  const habitHitsPrev = Number(habitLogRows[0]?.prev_week ?? 0);
  const maxHabitHits = habitsTotal * 7;
  const habitRateThis = maxHabitHits > 0 ? Math.round((habitHitsThis / maxHabitHits) * 100) : 0;
  const habitRatePrev = maxHabitHits > 0 ? Math.round((habitHitsPrev / maxHabitHits) * 100) : 0;
  const expenseThis = Number(financeRows[0]?.expense_this ?? 0);
  const expensePrev = Number(financeRows[0]?.expense_prev ?? 0);
  const incomeThis = Number(financeRows[0]?.income_this ?? 0);

  return NextResponse.json({
    range: { start: thisWeekStart, end: todayKey },
    focus: {
      thisWeek: focusThis,
      prevWeek: focusPrev,
      deltaPct: pctDelta(focusThis, focusPrev),
    },
    tasks: {
      completedThisWeek: tasksThis,
      completedPrevWeek: tasksPrev,
      deltaPct: pctDelta(tasksThis, tasksPrev),
      overdueCount: overdueTasks.length,
      overdue: overdueTasks.map((t) => ({
        id: String(t.id),
        title: String(t.title),
        priority: String(t.priority ?? "medium"),
        due: t.due_date ? String(t.due_date) : "",
      })),
    },
    habits: {
      total: habitsTotal,
      hitsThisWeek: habitHitsThis,
      rateThisWeek: habitRateThis,
      ratePrevWeek: habitRatePrev,
      deltaPts: habitRateThis - habitRatePrev,
    },
    finance: {
      expenseThisWeek: expenseThis,
      expensePrevWeek: expensePrev,
      expenseDeltaPct: pctDelta(expenseThis, expensePrev),
      incomeThisWeek: incomeThis,
      topCategories: topCatRows.map((r) => ({
        category: String(r.category),
        amount: Number(r.total ?? 0),
        pct: expenseThis > 0 ? Math.round((Number(r.total ?? 0) / expenseThis) * 100) : 0,
      })),
    },
    checkIns: checkinRows.map((c) => ({
      date: String(c.date),
      energy: Number(c.energy ?? 0),
      mood: String(c.mood ?? ""),
      win: String(c.win ?? ""),
    })),
  });
}

// 1-click Carry Forward: reschedule all overdue tasks to today
export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const today =
    typeof body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
      ? body.today
      : new Date().toISOString().slice(0, 10);

  const sql = getSql();
  const rows = await sql`
    UPDATE tasks
    SET due_date = ${today}::date, updated_at = NOW()
    WHERE user_id = ${user.id}
      AND status <> 'completed'
      AND due_date IS NOT NULL
      AND due_date::date < ${today}::date
    RETURNING id
  `;

  return NextResponse.json({ ok: true, carriedForward: rows.length });
}
