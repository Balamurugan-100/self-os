"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface CompanionOrbProps {
  dayScore: number;
  overdueCount: number;
  habitsRemaining: number;
  habitStreakDays: number;
  todayFocusMinutes: number;
  primeWindow?: string;
  comebackActive?: boolean;
  comebackDays?: number;
}

const HIDE_KEY = "selfos:orb-hidden:v1";

function readHidden(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

export function CompanionOrb({
  dayScore,
  overdueCount,
  habitsRemaining,
  habitStreakDays,
  todayFocusMinutes,
  primeWindow,
  comebackActive,
  comebackDays,
}: CompanionOrbProps) {
  const [hidden, setHidden] = useState<boolean>(() => readHidden());
  const [tipIndex, setTipIndex] = useState(0);

  if (hidden) {
    return (
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.removeItem(HIDE_KEY);
          } catch {}
          setHidden(false);
        }}
        className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
      >
        Show companion
      </button>
    );
  }

  const messages: string[] = [];
  if (comebackActive && (comebackDays ?? 0) >= 2) {
    messages.push(`Quiet for ${comebackDays}d — let's just knock out one tiny win.`);
  }
  if (dayScore >= 75) {
    messages.push(`Strong momentum today (${dayScore}). Keep it light and finish clean.`);
  } else if (habitsRemaining === 0 && habitStreakDays > 0) {
    messages.push(`All habits locked in! ${habitStreakDays}-day streak protected.`);
  }
  if (overdueCount > 0) {
    messages.push(`${overdueCount} overdue ${overdueCount === 1 ? "task" : "tasks"} waiting — clear the smallest one first.`);
  }
  if (todayFocusMinutes < 25) {
    messages.push(
      primeWindow && primeWindow !== "Not enough data"
        ? `Your peak focus is ${primeWindow}. Ready for a 25m sprint?`
        : "One 25m focus sprint beats a whole list of plans."
    );
  } else if (todayFocusMinutes >= 120) {
    messages.push(`You crossed ${Math.round(todayFocusMinutes / 60)}h of focus today. Solid work.`);
  }
  if (habitsRemaining > 0) {
    messages.push(`${habitsRemaining} ${habitsRemaining === 1 ? "habit" : "habits"} left to wrap the day.`);
  }
  if (messages.length === 0) {
    messages.push("Ready when you are. One small step at a time.");
  }

  const currentLine = messages[tipIndex % messages.length];

  const tone = comebackActive
    ? "from-amber-400/90 to-orange-500/70 shadow-amber-500/30"
    : dayScore >= 75
      ? "from-emerald-300/90 to-teal-500/70 shadow-emerald-500/30"
      : overdueCount > 0
        ? "from-[#9b9bff] to-[#6366f1]/80 shadow-[#7b7bff]/35"
        : "from-zinc-200/80 to-[#7b7bff]/70 shadow-[#7b7bff]/25";

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/25 px-4 py-2.5">
      <button
        type="button"
        onClick={() => setTipIndex((i) => i + 1)}
        title="Tap for another thought"
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
      >
        <span
          className={cn(
            "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br shadow-lg transition-all duration-500",
            tone
          )}
        >
          <span className="flex gap-1">
            <span className="h-1 w-1 rounded-full bg-zinc-950/80" />
            <span className="h-1 w-1 rounded-full bg-zinc-950/80" />
          </span>
        </span>
        <span className="truncate text-xs text-foreground/90">{currentLine}</span>
      </button>
      <div className="flex shrink-0 items-center gap-2">
        {messages.length > 1 && (
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {(tipIndex % messages.length) + 1}/{messages.length}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.setItem(HIDE_KEY, "1");
            } catch {}
            setHidden(true);
          }}
          aria-label="Hide companion orb"
          className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
        >
          Hide
        </button>
      </div>
    </div>
  );
}
