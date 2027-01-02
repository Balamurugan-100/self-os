import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { buildIntelligenceReport } from "@/lib/intelligence";

const FOCUS_TARGET_MINUTES = 120;

function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function dayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getUTCDay()];
}

function daysUntilDueDay(todayKey: string, dueDay: number): number {
  const [y, m, d] = todayKey.split("-").map(Number);
  if (dueDay >= d) {
    const lastDayThisMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const clamped = Math.min(dueDay, lastDayThisMonth);
    return clamped - d;
  }
  const lastDayThisMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lastDayNextMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const clampedNext = Math.min(dueDay, lastDayNextMonth);
  return lastDayThisMonth - d + clampedNext;
}

function computeStreak(dates: Set<string>, todayKey: string): number {
  let cursor = dates.has(todayKey) ? todayKey : addDays(todayKey, -1);
  if (!dates.has(cursor)) return 0;
  let streak = 0;
  while (dates.has(cursor) && streak < 90) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const todayParam = request.nextUrl.searchParams.get("today");
  const todayKey =
    todayParam && /^\d{4}-\d{2}-\d{2}$/.test(todayParam)
      ? todayParam
      : new Date().toISOString().slice(0, 10);

  const weekStartKey = addDays(todayKey, -6);
  const streakLookbackKey = addDays(todayKey, -60);
  const monthLookbackKey = addDays(todayKey, -31);

  const sql = getSql();
  const [
    tasks,
    completedTodayRows,
    timeRows,
    dailyTimeRows,
    recentSessionRows,
    habits,
    recentHabitLogs,
    goals,
    learningTopics,
    learningBlocks,
    accounts,
    cash,
    cards,
    recurringRows,
    monthFinance,
    todayFinanceRows,
    topCategoryRows,
    presetRows,
    lastMonthExpenseRows,
    dailyExpenseRows,
    recent30TimeRows,
    budgetRows,
    monthCategorySpendRows,
  ] = await Promise.all([
    sql`
      SELECT id, title, priority, status, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
      FROM tasks
      WHERE user_id = ${user.id} AND status <> 'completed'
      ORDER BY
        CASE WHEN due_date IS NOT NULL AND due_date::date < ${todayKey}::date THEN 0
             WHEN due_date IS NOT NULL AND due_date::date = ${todayKey}::date THEN 1
             ELSE 2 END ASC,
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
        due_date ASC NULLS LAST,
        created_at DESC
    `,
    sql`
      SELECT COUNT(*)::int AS count
      FROM tasks
      WHERE user_id = ${user.id}
        AND status = 'completed'
        AND completed_at::date = ${todayKey}::date
    `,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN start_time::date = ${todayKey}::date THEN duration_minutes ELSE 0 END), 0) AS today_minutes,
        COALESCE(SUM(CASE WHEN start_time::date >= ${weekStartKey}::date AND start_time::date <= ${todayKey}::date THEN duration_minutes ELSE 0 END), 0) AS week_minutes
      FROM time_entries
      WHERE user_id = ${user.id}
    `,
    sql`
      SELECT TO_CHAR(start_time::date, 'YYYY-MM-DD') AS day,
             COALESCE(SUM(duration_minutes), 0)::int AS minutes
      FROM time_entries
      WHERE user_id = ${user.id}
        AND start_time::date >= ${weekStartKey}::date
        AND start_time::date <= ${todayKey}::date
      GROUP BY start_time::date
    `,
    sql`
      SELECT id, title, duration_minutes, category, start_time
      FROM time_entries
      WHERE user_id = ${user.id}
      ORDER BY start_time DESC
      LIMIT 4
    `,
    sql`SELECT id, name, category FROM habits WHERE user_id = ${user.id} ORDER BY created_at ASC`,
    sql`
      SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS completed_date
      FROM habit_logs
      WHERE user_id = ${user.id}
        AND completed_date >= ${streakLookbackKey}::date
        AND completed_date <= ${todayKey}::date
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
    sql`
      SELECT id, name, category, amount, due_day
      FROM finance_recurring
      WHERE user_id = ${user.id} AND active = TRUE
      ORDER BY due_day ASC
    `,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' AND NOT exclude_from_stats THEN amount ELSE 0 END), 0) AS expense
      FROM finance
      WHERE user_id = ${user.id}
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date)
    `,
    sql`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type = 'expense' AND NOT exclude_from_stats THEN amount ELSE 0 END), 0) AS expense
      FROM finance
      WHERE user_id = ${user.id}
        AND date::date = ${todayKey}::date
    `,
    sql`
      SELECT category, COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date)
      GROUP BY category
      ORDER BY total DESC
      LIMIT 4
    `,
    sql`
      SELECT id, label, type, category, amount, source
      FROM finance_presets
      WHERE user_id = ${user.id}
      ORDER BY created_at ASC
      LIMIT 8
    `,
    sql`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date - INTERVAL '1 month')
    `,
    sql`
      SELECT TO_CHAR(date::date, 'YYYY-MM-DD') AS day, COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date::date >= ${monthLookbackKey}::date
        AND date::date <= ${todayKey}::date
      GROUP BY date::date
    `,
    sql`
      SELECT start_time, duration_minutes
      FROM time_entries
      WHERE user_id = ${user.id}
        AND start_time::date >= ${monthLookbackKey}::date
        AND start_time::date <= ${todayKey}::date
    `,
    sql`
      SELECT category, allocated_amount
      FROM budgets
      WHERE user_id = ${user.id}
    `.catch(() => []),
    sql`
      SELECT LOWER(category) AS cat, COALESCE(SUM(amount), 0) AS total
      FROM finance
      WHERE user_id = ${user.id}
        AND type = 'expense' AND NOT exclude_from_stats
        AND date_trunc('month', date) = date_trunc('month', ${todayKey}::date)
      GROUP BY LOWER(category)
    `.catch(() => []),
  ]);

  const dueToday = tasks.filter((t) => !t.due_date || String(t.due_date) <= todayKey);
  const overdue = tasks.filter((t) => t.due_date && String(t.due_date) < todayKey);
  const completedTasksToday = Number(completedTodayRows[0]?.count ?? 0);

  // Build 7-day focus trend
  const dailyMap = new Map<string, number>();
  for (const row of dailyTimeRows) {
    dailyMap.set(String(row.day), Number(row.minutes ?? 0));
  }
  const dailyTrend = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStartKey, i);
    return {
      date,
      label: date === todayKey ? "Today" : dayLabel(date),
      minutes: dailyMap.get(date) ?? 0,
    };
  });

  // Build habit log maps & streaks
  const habitDatesMap = new Map<string, Set<string>>();
  const allHabitActiveDates = new Set<string>();
  for (const row of recentHabitLogs) {
    const hid = String(row.habit_id);
    const dk = String(row.completed_date);
    allHabitActiveDates.add(dk);
    if (!habitDatesMap.has(hid)) habitDatesMap.set(hid, new Set());
    habitDatesMap.get(hid)!.add(dk);
  }
  const overallHabitStreak = computeStreak(allHabitActiveDates, todayKey);

  const last7Keys = Array.from({ length: 7 }, (_, i) => addDays(weekStartKey, i));
  const habitsList = habits.map((h) => {
    const id = String(h.id);
    const dates = habitDatesMap.get(id) ?? new Set<string>();
    return {
      id,
      name: String(h.name),
      category: String(h.category),
      doneToday: dates.has(todayKey),
      streak: computeStreak(dates, todayKey),
      weekDots: last7Keys.map((dk) => dates.has(dk)),
    };
  });
  const habitsDoneToday = habitsList.filter((h) => h.doneToday).length;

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

  const monthlyRecurring = recurringRows.reduce((sum, r) => sum + Number(r.amount ?? 0), 0);
  const upcomingRecurring = recurringRows
    .map((r) => {
      const dueDay = Number(r.due_day ?? 1);
      return {
        id: String(r.id),
        name: String(r.name),
        category: String(r.category),
        amount: Number(r.amount ?? 0),
        dueDay,
        daysUntil: daysUntilDueDay(todayKey, dueDay),
      };
    })
    .filter((r) => r.daysUntil >= 0 && r.daysUntil <= 7)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 5);

  const monthIncome = Number(monthFinance[0]?.income ?? 0);
  const monthExpense = Number(monthFinance[0]?.expense ?? 0);
  const todayIncome = Number(todayFinanceRows[0]?.income ?? 0);
  const todayExpense = Number(todayFinanceRows[0]?.expense ?? 0);

  const topCategories = topCategoryRows.map((c) => {
    const amount = Number(c.total ?? 0);
    return {
      category: String(c.category),
      amount,
      pct: monthExpense > 0 ? Math.round((amount / monthExpense) * 100) : 0,
    };
  });

  const todayMinutes = Number(timeRows[0]?.today_minutes ?? 0);
  const weekMinutes = Number(timeRows[0]?.week_minutes ?? 0);
  const inProgressBlocks = Number(learningBlocks[0]?.learning ?? 0);

  // Day Momentum Score (0-100)
  const habitScore = habitsList.length > 0 ? Math.round((habitsDoneToday / habitsList.length) * 100) : 0;
  const taskPool = dueToday.length + completedTasksToday;
  const taskScore = taskPool > 0 ? Math.round((completedTasksToday / taskPool) * 100) : 100;
  const focusScore = Math.min(100, Math.round((todayMinutes / FOCUS_TARGET_MINUTES) * 100));

  const weights = {
    habits: habitsList.length > 0 ? 0.4 : 0,
    tasks: taskPool > 0 ? 0.35 : 0,
    focus: 0.25,
  };
  const totalWeight = weights.habits + weights.tasks + weights.focus;
  const dayScore =
    totalWeight > 0
      ? Math.round((habitScore * weights.habits + taskScore * weights.tasks + focusScore * weights.focus) / totalWeight)
      : 0;

  // Smart daily nudges
  const insights: {
    id: string;
    tone: "danger" | "warn" | "good" | "info";
    title: string;
    detail: string;
    href: string;
    actionLabel: string;
  }[] = [];

  if (overdue.length > 0) {
    insights.push({
      id: "overdue",
      tone: "danger",
      title: `${overdue.length} overdue ${overdue.length === 1 ? "task" : "tasks"}`,
      detail: `Top priority: ${String(overdue[0].title)}`,
      href: "/tasks",
      actionLabel: "Triage",
    });
  }

  if (upcomingRecurring.length > 0) {
    const next = upcomingRecurring[0];
    const when = next.daysUntil === 0 ? "due today" : next.daysUntil === 1 ? "due tomorrow" : `due in ${next.daysUntil}d`;
    insights.push({
      id: "bill",
      tone: next.daysUntil <= 1 ? "warn" : "info",
      title: `${next.name} ${when}`,
      detail:
        upcomingRecurring.length > 1
          ? `+${upcomingRecurring.length - 1} more recurring due this week`
          : `Category: ${next.category}`,
      href: "/finance",
      actionLabel: "Bills",
    });
  }

  if (habitsList.length > 0 && habitsDoneToday === habitsList.length) {
    insights.push({
      id: "habits-complete",
      tone: "good",
      title: "All habits complete today",
      detail: overallHabitStreak > 1 ? `${overallHabitStreak}-day streak going strong.` : "Great momentum today.",
      href: "/habits",
      actionLabel: "View",
    });
  } else if (habitsList.length > 0 && habitsList.length - habitsDoneToday <= 2) {
    const remaining = habitsList.length - habitsDoneToday;
    insights.push({
      id: "habits-close",
      tone: "good",
      title: `${remaining} ${remaining === 1 ? "habit" : "habits"} left for a perfect day`,
      detail: `Complete to lock in your streak.`,
      href: "/habits",
      actionLabel: "Check off",
    });
  }

  if (todayMinutes < FOCUS_TARGET_MINUTES) {
    const left = FOCUS_TARGET_MINUTES - todayMinutes;
    const h = Math.floor(left / 60);
    const m = left % 60;
    const leftStr = h > 0 ? `${h}h ${m}m` : `${m}m`;
    insights.push({
      id: "focus-goal",
      tone: "info",
      title: todayMinutes === 0 ? "Start your first focus block" : `${leftStr} to hit 2h focus target`,
      detail: `${Math.round((todayMinutes / FOCUS_TARGET_MINUTES) * 100)}% of daily target complete.`,
      href: "/tasks",
      actionLabel: "Focus",
    });
  }

  if (monthIncome > 0 && monthExpense / monthIncome >= 0.8) {
    const ratio = Math.round((monthExpense / monthIncome) * 100);
    insights.push({
      id: "spend-ratio",
      tone: ratio >= 100 ? "danger" : "warn",
      title: `Spending at ${ratio}% of month income`,
      detail: topCategories[0] ? `Highest: ${topCategories[0].category} (${topCategories[0].pct}%)` : "Review expenses.",
      href: "/finance",
      actionLabel: "Review",
    });
  }

  if (inProgressBlocks > 0) {
    insights.push({
      id: "learning",
      tone: "info",
      title: `${inProgressBlocks} ${inProgressBlocks === 1 ? "concept" : "concepts"} in progress`,
      detail: "Spend 15m reinforcing one today.",
      href: "/learning",
      actionLabel: "Study",
    });
  }

  // Build intelligence report (pure statistical / classical ML, runs in <5ms)
  const dailyFocusMinutes = new Map<string, number>();
  const focusEntries = recent30TimeRows.map((row) => {
    const startTime = row.start_time ? new Date(String(row.start_time)).toISOString() : "";
    const durationMinutes = Number(row.duration_minutes ?? 0);
    if (startTime && durationMinutes > 0) {
      const dk = startTime.slice(0, 10);
      dailyFocusMinutes.set(dk, (dailyFocusMinutes.get(dk) ?? 0) + durationMinutes);
    }
    return { startTime, durationMinutes };
  });

  const dailyHabitCounts = new Map<string, number>();
  for (const row of recentHabitLogs) {
    const dk = String(row.completed_date);
    dailyHabitCounts.set(dk, (dailyHabitCounts.get(dk) ?? 0) + 1);
  }

  const monthSpendByCat = new Map<string, number>();
  for (const r of monthCategorySpendRows) {
    monthSpendByCat.set(String(r.cat), Number(r.total ?? 0));
  }
  const budgets = budgetRows.map((b) => {
    const category = String(b.category);
    const allocated = Number(b.allocated_amount ?? 0);
    const spent = monthSpendByCat.get(category.toLowerCase()) ?? 0;
    return {
      category,
      allocated,
      spent,
      pct: allocated > 0 ? Math.round((spent / allocated) * 100) : 0,
    };
  });

  const intelligence = buildIntelligenceReport({
    todayKey,
    monthExpense,
    monthIncome,
    lastMonthExpense: Number(lastMonthExpenseRows[0]?.total ?? 0),
    monthlyRecurring,
    dailyExpenses: dailyExpenseRows.map((r) => ({ day: String(r.day), total: Number(r.total ?? 0) })),
    focusEntries,
    habits: habitsList.map((h) => ({
      id: h.id,
      name: h.name,
      streak: h.streak,
      doneToday: h.doneToday,
      completedDates: habitDatesMap.get(h.id) ?? new Set<string>(),
    })),
    dailyFocusMinutes,
    dailyHabitCounts,
    overdueTasks: overdue.map((t) => ({ id: String(t.id), title: String(t.title) })),
    upcomingRecurring: upcomingRecurring.map((r) => ({ name: r.name, amount: r.amount, daysUntil: r.daysUntil })),
    todayFocusMinutes: todayMinutes,
    budgets,
  });

  return NextResponse.json({
    intelligence,
    summary: {
      dayScore,
      completedTasksToday,
      focusTargetMinutes: FOCUS_TARGET_MINUTES,
      habitStreakDays: overallHabitStreak,
      breakdown: {
        habits: habitScore,
        tasks: taskScore,
        focus: focusScore,
      },
    },
    insights: insights.slice(0, 4),
    tasks: {
      openCount: tasks.length,
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      completedTodayCount: completedTasksToday,
      topDue: dueToday.slice(0, 8).map((t) => ({
        id: String(t.id),
        title: String(t.title),
        priority: String(t.priority ?? "medium"),
        due: t.due_date ? String(t.due_date) : "",
        overdue: Boolean(t.due_date && String(t.due_date) < todayKey),
      })),
    },
    focus: {
      todayMinutes,
      weekMinutes,
      dailyTrend,
      recentSessions: recentSessionRows.map((s) => ({
        id: String(s.id),
        title: String(s.title),
        durationMinutes: Number(s.duration_minutes ?? 0),
        category: String(s.category ?? "work"),
        startTime: s.start_time ? new Date(String(s.start_time)).toISOString() : "",
      })),
    },
    habits: {
      total: habitsList.length,
      doneToday: habitsDoneToday,
      streakDays: overallHabitStreak,
      items: habitsList.slice(0, 10),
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
      inProgressBlocks,
    },
    finance: {
      totalAssets,
      cardsDue,
      netWorth,
      monthlyRecurring,
      monthIncome,
      monthExpense,
      todayIncome,
      todayExpense,
      upcomingRecurring,
      topCategories,
      presets: presetRows.map((p) => ({
        id: String(p.id),
        label: String(p.label),
        type: String(p.type),
        category: String(p.category),
        amount: Number(p.amount ?? 0),
        source: String(p.source ?? ""),
      })),
    },
  });
}
