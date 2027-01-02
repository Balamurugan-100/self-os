// Pure TypeScript statistical / classical-ML engine for SelfOS.
// Zero LLMs, zero GPU, zero external calls — runs in <5ms on Vercel serverless.

export interface SpendForecast {
  projectedMonthTotal: number;
  dailyBurnRate: number;
  lastMonthTotal: number;
  deltaPct: number | null;
  daysElapsed: number;
  daysRemaining: number;
  safeDailyBudget: number | null;
  confidence: "low" | "medium" | "high";
}

export interface SpendAnomaly {
  date: string;
  amount: number;
  baselineMean: number;
  zScore: number;
  category?: string;
}

export interface FocusPattern {
  primeWindow: string;
  primeWindowMinutes: number;
  primeAvgSession: number;
  bestWeekday: string;
  consistencyScore: number; // 0-100 based on coefficient of variation
  windows: { label: string; minutes: number; pct: number }[];
}

export interface HabitRisk {
  id: string;
  name: string;
  streak: number;
  completionProb: number; // 0-100
  risk: "high" | "medium" | "low";
  reason: string;
}

export interface MomentumTrend {
  direction: "accelerating" | "steady" | "slipping";
  slope: number;
  deltaPct: number;
  label: string;
}

export interface SmartReminder {
  id: string;
  kind: "bill" | "overdue" | "streak" | "anomaly" | "focus" | "checkin" | "budget";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  href: string;
  targetType?: "task" | "habit";
  targetId?: string;
}

export interface ComebackState {
  active: boolean;
  daysQuiet: number;
  message: string;
}

export interface CorrelationInsight {
  id: string;
  title: string;
  detail: string;
  strength: number; // absolute lift % or |r|
  direction: "positive" | "negative";
}

export interface IntelligenceReport {
  generatedAt: string;
  spendForecast: SpendForecast;
  anomalies: SpendAnomaly[];
  focusPattern: FocusPattern;
  habitRisks: HabitRisk[];
  momentumTrend: MomentumTrend;
  correlations: CorrelationInsight[];
  comeback: ComebackState;
  recommendedAction: { title: string; reason: string; href: string; label: string } | null;
  reminders: SmartReminder[];
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[], avg: number): number {
  if (values.length < 2) return 0;
  const variance = values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

// Simple Ordinary Least Squares slope across y[0..n-1] with x = 0..n-1
function olsSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = mean(values);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - xMean;
    num += dx * (values[i] - yMean);
    den += dx * dx;
  }
  return den === 0 ? 0 : num / den;
}

function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function forecastMonthlySpend(params: {
  todayKey: string;
  monthExpense: number;
  monthIncome: number;
  lastMonthExpense: number;
  monthlyRecurring: number;
}): SpendForecast {
  const [y, m, d] = params.todayKey.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysElapsed = Math.max(1, d);
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const currentDailyRate = params.monthExpense / daysElapsed;
  const lastMonthDailyRate = params.lastMonthExpense / Math.max(1, new Date(Date.UTC(y, m - 1, 0)).getUTCDate());

  // Bayesian shrinkage: blend current month burn rate with last month's prior early in the month
  const weightCurrent = Math.min(1, daysElapsed / 10);
  const blendedRate =
    params.lastMonthExpense > 0
      ? currentDailyRate * weightCurrent + lastMonthDailyRate * (1 - weightCurrent)
      : currentDailyRate;

  const projectedMonthTotal = Math.round(params.monthExpense + blendedRate * daysRemaining);
  const deltaPct =
    params.lastMonthExpense > 0
      ? Math.round(((projectedMonthTotal - params.lastMonthExpense) / params.lastMonthExpense) * 100)
      : null;

  const remainingBudget = params.monthIncome > 0 ? params.monthIncome - params.monthExpense : null;
  const safeDailyBudget =
    remainingBudget !== null && daysRemaining > 0 ? Math.max(0, Math.round(remainingBudget / daysRemaining)) : null;

  const confidence: SpendForecast["confidence"] =
    daysElapsed >= 14 ? "high" : daysElapsed >= 6 ? "medium" : "low";

  return {
    projectedMonthTotal,
    dailyBurnRate: Math.round(blendedRate),
    lastMonthTotal: Math.round(params.lastMonthExpense),
    deltaPct,
    daysElapsed,
    daysRemaining,
    safeDailyBudget,
    confidence,
  };
}

export function detectSpendAnomalies(params: {
  todayKey: string;
  dailyExpenses: { day: string; total: number }[];
}): SpendAnomaly[] {
  const map = new Map<string, number>();
  for (const row of params.dailyExpenses) {
    map.set(row.day, (map.get(row.day) ?? 0) + row.total);
  }

  // Build 30-day history excluding today for clean baseline
  const baseline: number[] = [];
  for (let i = 30; i >= 1; i--) {
    const k = addDays(params.todayKey, -i);
    const v = map.get(k) ?? 0;
    if (v > 0) baseline.push(v);
  }
  if (baseline.length < 5) return [];

  const avg = mean(baseline);
  const sd = stdDev(baseline, avg);
  if (sd <= 0) return [];

  const anomalies: SpendAnomaly[] = [];
  for (let i = 0; i <= 2; i++) {
    const dk = addDays(params.todayKey, -i);
    const amt = map.get(dk) ?? 0;
    if (amt <= 0) continue;
    const z = (amt - avg) / sd;
    if (z >= 1.8) {
      anomalies.push({
        date: dk,
        amount: Math.round(amt),
        baselineMean: Math.round(avg),
        zScore: Math.round(z * 10) / 10,
      });
    }
  }
  return anomalies;
}

export function analyzeFocusPatterns(params: {
  entries: { startTime: string; durationMinutes: number }[];
  todayKey: string;
}): FocusPattern {
  const buckets: { label: string; minutes: number; count: number }[] = [
    { label: "Morning", minutes: 0, count: 0 },
    { label: "Afternoon", minutes: 0, count: 0 },
    { label: "Evening", minutes: 0, count: 0 },
    { label: "Night", minutes: 0, count: 0 },
  ];
  const byWeekday = new Array<number>(7).fill(0);
  const byDay = new Map<string, number>();

  for (const e of params.entries) {
    if (!e.startTime || e.durationMinutes <= 0) continue;
    const dt = new Date(e.startTime);
    if (Number.isNaN(dt.getTime())) continue;
    const hour = dt.getHours();
    const idx = hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 17 ? 1 : hour >= 17 && hour < 22 ? 2 : 3;
    buckets[idx].minutes += e.durationMinutes;
    buckets[idx].count += 1;
    byWeekday[dt.getDay()] += e.durationMinutes;
    const dk = dt.toISOString().slice(0, 10);
    byDay.set(dk, (byDay.get(dk) ?? 0) + e.durationMinutes);
  }

  const totalMins = buckets.reduce((s, b) => s + b.minutes, 0);
  const prime = [...buckets].sort((a, b) => b.minutes - a.minutes)[0];
  let bestDayIdx = 0;
  for (let i = 1; i < 7; i++) {
    if (byWeekday[i] > byWeekday[bestDayIdx]) bestDayIdx = i;
  }

  // Consistency score over last 14 days via coefficient of variation
  const last14 = Array.from({ length: 14 }, (_, i) => byDay.get(addDays(params.todayKey, -(13 - i))) ?? 0);
  const avg14 = mean(last14);
  const sd14 = stdDev(last14, avg14);
  const consistencyScore =
    avg14 <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(100 - (sd14 / (avg14 * 2)) * 100)));

  return {
    primeWindow: totalMins > 0 ? prime.label : "Not enough data",
    primeWindowMinutes: prime.minutes,
    primeAvgSession: prime.count > 0 ? Math.round(prime.minutes / prime.count) : 0,
    bestWeekday: totalMins > 0 ? WEEKDAYS[bestDayIdx] : "—",
    consistencyScore,
    windows: buckets.map((b) => ({
      label: b.label,
      minutes: b.minutes,
      pct: totalMins > 0 ? Math.round((b.minutes / totalMins) * 100) : 0,
    })),
  };
}

export function predictHabitRisks(params: {
  habits: { id: string; name: string; streak: number; doneToday: boolean; completedDates: Set<string> }[];
  todayKey: string;
}): HabitRisk[] {
  const todayDow = weekdayOf(params.todayKey);
  const dowName = WEEKDAYS[todayDow];

  const risks: HabitRisk[] = [];
  for (const h of params.habits) {
    if (h.doneToday) continue;

    // 1. EWMA over last 21 days (alpha = 0.25)
    let ewma = 0.5;
    for (let i = 21; i >= 1; i--) {
      const done = h.completedDates.has(addDays(params.todayKey, -i)) ? 1 : 0;
      ewma = 0.25 * done + 0.75 * ewma;
    }

    // 2. Laplace-smoothed empirical probability for today's weekday over last 60 days
    let dowHits = 0;
    let dowTotal = 0;
    for (let i = 7; i <= 56; i += 7) {
      dowTotal++;
      if (h.completedDates.has(addDays(params.todayKey, -i))) dowHits++;
    }
    const dowProb = (dowHits + 1) / (dowTotal + 2);

    const prob = Math.round((0.6 * ewma + 0.4 * dowProb) * 100);
    const risk: HabitRisk["risk"] =
      h.streak >= 3 && prob < 65 ? "high" : prob < 45 ? "high" : prob < 70 ? "medium" : "low";

    const reason =
      h.streak >= 3 && prob < 65
        ? `${h.streak}d streak at risk · ${dowName}s tend to dip`
        : dowProb < 0.45
          ? `Historically skipped on ${dowName}s (${Math.round(dowProb * 100)}%)`
          : `Recent completion momentum: ${prob}%`;

    risks.push({
      id: h.id,
      name: h.name,
      streak: h.streak,
      completionProb: prob,
      risk,
      reason,
    });
  }

  return risks.sort((a, b) => {
    const score = (r: HabitRisk) => (r.risk === "high" ? 3 : r.risk === "medium" ? 2 : 1) * 100 + r.streak;
    return score(b) - score(a);
  });
}

export function computeMomentumTrend(params: {
  todayKey: string;
  dailyFocusMinutes: Map<string, number>;
  dailyHabitCounts: Map<string, number>;
  totalHabits: number;
}): MomentumTrend {
  const scores = Array.from({ length: 14 }, (_, i) => {
    const dk = addDays(params.todayKey, -(13 - i));
    const focusPart = Math.min(1, (params.dailyFocusMinutes.get(dk) ?? 0) / 120) * 50;
    const habitPart =
      params.totalHabits > 0
        ? Math.min(1, (params.dailyHabitCounts.get(dk) ?? 0) / params.totalHabits) * 50
        : 0;
    return focusPart + habitPart;
  });

  const slope = Math.round(olsSlope(scores) * 100) / 100;
  const firstHalf = mean(scores.slice(0, 7));
  const secondHalf = mean(scores.slice(7));
  const deltaPct = firstHalf > 0 ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100) : 0;

  const direction: MomentumTrend["direction"] =
    slope > 0.8 ? "accelerating" : slope < -0.8 ? "slipping" : "steady";

  const label =
    direction === "accelerating"
      ? "Momentum building over the last 14 days"
      : direction === "slipping"
        ? "Momentum dipped vs last week — small win today helps"
        : "Consistent pace across the last 2 weeks";

  return { direction, slope, deltaPct, label };
}

function computeCorrelations(params: {
  todayKey: string;
  habits: { id: string; name: string; completedDates: Set<string> }[];
  dailyFocusMinutes: Map<string, number>;
  dailyExpenses: { day: string; total: number }[];
}): CorrelationInsight[] {
  const insights: CorrelationInsight[] = [];
  const expenseMap = new Map<string, number>();
  for (const row of params.dailyExpenses) {
    expenseMap.set(row.day, (expenseMap.get(row.day) ?? 0) + row.total);
  }

  // Last 30 days
  const days = Array.from({ length: 30 }, (_, i) => addDays(params.todayKey, -i));

  for (const h of params.habits) {
    const doneFocus: number[] = [];
    const missFocus: number[] = [];
    for (const dk of days) {
      const f = params.dailyFocusMinutes.get(dk) ?? 0;
      if (h.completedDates.has(dk)) doneFocus.push(f);
      else missFocus.push(f);
    }
    if (doneFocus.length >= 3 && missFocus.length >= 3) {
      const avgDone = mean(doneFocus);
      const avgMiss = mean(missFocus);
      if (avgMiss > 0) {
        const lift = Math.round(((avgDone - avgMiss) / avgMiss) * 100);
        if (Math.abs(lift) >= 20) {
          insights.push({
            id: `corr-focus-${h.id}`,
            title: `${h.name} ↔ Focus`,
            detail:
              lift > 0
                ? `Focus is ${lift}% higher on days you complete ${h.name} (${Math.round(avgDone)}m vs ${Math.round(avgMiss)}m)`
                : `Focus averages ${Math.round(avgDone)}m on ${h.name} days vs ${Math.round(avgMiss)}m otherwise`,
            strength: Math.abs(lift),
            direction: lift > 0 ? "positive" : "negative",
          });
        }
      }
    }
  }

  // Compare daily spend on days with ≥1 habit vs 0 habits
  const activeSpend: number[] = [];
  const idleSpend: number[] = [];
  for (const dk of days) {
    const s = expenseMap.get(dk) ?? 0;
    if (s <= 0) continue;
    const anyHabit = params.habits.some((h) => h.completedDates.has(dk));
    if (anyHabit) activeSpend.push(s);
    else idleSpend.push(s);
  }
  if (activeSpend.length >= 3 && idleSpend.length >= 3) {
    const avgActive = mean(activeSpend);
    const avgIdle = mean(idleSpend);
    if (avgIdle > 0) {
      const diffPct = Math.round(((avgActive - avgIdle) / avgIdle) * 100);
      if (Math.abs(diffPct) >= 15) {
        insights.push({
          id: "corr-spend-habits",
          title: "Habits ↔ Daily Spend",
          detail:
            diffPct < 0
              ? `You spend ${Math.abs(diffPct)}% less on days you hit at least 1 habit`
              : `Daily spend averages ${diffPct}% higher on active habit days`,
          strength: Math.abs(diffPct),
          direction: diffPct < 0 ? "positive" : "negative",
        });
      }
    }
  }

  return insights.sort((a, b) => b.strength - a.strength).slice(0, 3);
}

export function buildIntelligenceReport(params: {
  todayKey: string;
  monthExpense: number;
  monthIncome: number;
  lastMonthExpense: number;
  monthlyRecurring: number;
  dailyExpenses: { day: string; total: number }[];
  focusEntries: { startTime: string; durationMinutes: number }[];
  habits: { id: string; name: string; streak: number; doneToday: boolean; completedDates: Set<string> }[];
  dailyFocusMinutes: Map<string, number>;
  dailyHabitCounts: Map<string, number>;
  overdueTasks: { id?: string; title: string }[];
  upcomingRecurring: { name: string; amount: number; daysUntil: number }[];
  todayFocusMinutes: number;
  budgets?: { category: string; allocated: number; spent: number; pct: number }[];
}): IntelligenceReport {
  const spendForecast = forecastMonthlySpend({
    todayKey: params.todayKey,
    monthExpense: params.monthExpense,
    monthIncome: params.monthIncome,
    lastMonthExpense: params.lastMonthExpense,
    monthlyRecurring: params.monthlyRecurring,
  });
  const anomalies = detectSpendAnomalies({
    todayKey: params.todayKey,
    dailyExpenses: params.dailyExpenses,
  });
  const focusPattern = analyzeFocusPatterns({
    entries: params.focusEntries,
    todayKey: params.todayKey,
  });
  const habitRisks = predictHabitRisks({
    habits: params.habits,
    todayKey: params.todayKey,
  });
  const momentumTrend = computeMomentumTrend({
    todayKey: params.todayKey,
    dailyFocusMinutes: params.dailyFocusMinutes,
    dailyHabitCounts: params.dailyHabitCounts,
    totalHabits: params.habits.length,
  });

  // Build smart reminders (feeds both Web Notification Center & Mobile Reminders)
  const reminders: SmartReminder[] = [];
  if (params.overdueTasks.length > 0) {
    reminders.push({
      id: `overdue-${params.overdueTasks[0].id ?? params.todayKey}`,
      kind: "overdue",
      severity: "high",
      title: `${params.overdueTasks.length} overdue ${params.overdueTasks.length === 1 ? "task" : "tasks"}`,
      detail: `Start with: ${params.overdueTasks[0].title}`,
      href: "/tasks",
      targetType: params.overdueTasks[0].id ? "task" : undefined,
      targetId: params.overdueTasks[0].id,
    });
  }
  for (const bill of params.upcomingRecurring.filter((b) => b.daysUntil <= 3).slice(0, 2)) {
    const when = bill.daysUntil === 0 ? "today" : bill.daysUntil === 1 ? "tomorrow" : `in ${bill.daysUntil} days`;
    reminders.push({
      id: `bill-${bill.name}-${params.todayKey}`,
      kind: "bill",
      severity: bill.daysUntil <= 1 ? "high" : "medium",
      title: `${bill.name} due ${when}`,
      detail: `Upcoming recurring payment`,
      href: "/finance",
    });
  }
  const topRisk = habitRisks.find((h) => h.risk === "high");
  if (topRisk) {
    reminders.push({
      id: `streak-${topRisk.id}-${params.todayKey}`,
      kind: "streak",
      severity: topRisk.streak >= 3 ? "high" : "medium",
      title: `Protect "${topRisk.name}"`,
      detail: topRisk.reason,
      href: "/habits",
      targetType: "habit",
      targetId: topRisk.id,
    });
  }
  if (anomalies.length > 0) {
    const a = anomalies[0];
    reminders.push({
      id: `anomaly-${a.date}`,
      kind: "anomaly",
      severity: "medium",
      title: `Unusual spend spike (${a.zScore}σ)`,
      detail: `${a.date} was well above your daily avg`,
      href: "/finance",
    });
  }
  for (const b of (params.budgets ?? []).filter((x) => x.pct >= 80).slice(0, 2)) {
    reminders.push({
      id: `budget-${b.category.toLowerCase()}-${params.todayKey}`,
      kind: "budget",
      severity: b.pct >= 100 ? "high" : "medium",
      title: `${b.category} budget at ${b.pct}%`,
      detail: b.pct >= 100 ? "Over monthly cap — review spend" : "Approaching monthly cap",
      href: "/finance",
    });
  }
  if (params.todayFocusMinutes < 25) {
    reminders.push({
      id: `focus-start-${params.todayKey}`,
      kind: "focus",
      severity: "low",
      title: "Log your first 25m focus block",
      detail:
        focusPattern.primeWindow !== "Not enough data"
          ? `Your peak focus window is ${focusPattern.primeWindow}`
          : "Build momentum with one focused block",
      href: "/tasks",
    });
  }
  reminders.push({
    id: `checkin-${params.todayKey}`,
    kind: "checkin",
    severity: "low",
    title: "Evening wind-down check-in",
    detail: "Rate energy, capture 1 win, set tomorrow's #1",
    href: "/dashboard",
  });

  // Recommended Next Action
  let recommendedAction: IntelligenceReport["recommendedAction"] = null;
  if (params.overdueTasks.length > 0) {
    recommendedAction = {
      title: `Clear "${params.overdueTasks[0].title}"`,
      reason: `Overdue task dragging your day score.`,
      href: "/tasks",
      label: "Open Focus",
    };
  } else if (topRisk) {
    recommendedAction = {
      title: `Complete "${topRisk.name}"`,
      reason: topRisk.reason,
      href: "/habits",
      label: "Open Habits",
    };
  } else if (params.todayFocusMinutes < 60) {
    recommendedAction = {
      title: `Run a 25m focus sprint`,
      reason:
        focusPattern.primeWindow !== "Not enough data"
          ? `Prime window: ${focusPattern.primeWindow} (avg ${focusPattern.primeAvgSession}m)`
          : "Best way to lock in today's momentum.",
      href: "/tasks",
      label: "Start Focus",
    };
  }

  const correlations = computeCorrelations({
    todayKey: params.todayKey,
    habits: params.habits,
    dailyFocusMinutes: params.dailyFocusMinutes,
    dailyExpenses: params.dailyExpenses,
  });

  // Gentle Comeback Mode: if 2+ consecutive days had 0 focus and 0 habits
  let daysQuiet = 0;
  for (let i = 0; i < 14; i++) {
    const dk = addDays(params.todayKey, -i);
    const hasFocus = (params.dailyFocusMinutes.get(dk) ?? 0) > 0;
    const hasHabit = (params.dailyHabitCounts.get(dk) ?? 0) > 0;
    if (hasFocus || hasHabit) break;
    daysQuiet++;
  }
  const hasAnyHistory = params.dailyFocusMinutes.size > 0 || params.dailyHabitCounts.size > 0;
  const comeback: ComebackState =
    hasAnyHistory && daysQuiet >= 2
      ? {
          active: true,
          daysQuiet,
          message: `Been quiet for ${daysQuiet} days — no guilt. Pick just 1 tiny win to restart.`,
        }
      : { active: false, daysQuiet: 0, message: "" };

  return {
    generatedAt: new Date().toISOString(),
    spendForecast,
    anomalies,
    focusPattern,
    habitRisks: habitRisks.slice(0, 4),
    momentumTrend,
    correlations,
    comeback,
    recommendedAction,
    reminders,
  };
}
