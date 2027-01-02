"use client";

import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

export interface ActiveFocusState {
  taskId?: string;
  title: string;
  startedAt: number; // epoch ms when current run started (0 if paused)
  elapsedMs: number; // accumulated ms before current run
  running: boolean;
}

export const ACTIVE_FOCUS_KEY = "selfos:active-focus:v1";

export function readActiveFocus(): ActiveFocusState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveFocusState;
    return parsed && typeof parsed.title === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function startActiveFocus(title: string, taskId?: string) {
  if (typeof window === "undefined") return;
  const next: ActiveFocusState = {
    taskId,
    title,
    startedAt: Date.now(),
    elapsedMs: 0,
    running: true,
  };
  try {
    localStorage.setItem(ACTIVE_FOCUS_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new CustomEvent("selfos:focus-change"));
}

function clearActiveFocus() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ACTIVE_FOCUS_KEY);
  } catch {}
  window.dispatchEvent(new CustomEvent("selfos:focus-change"));
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${p(mins)}:${p(secs)}` : `${p(mins)}:${p(secs)}`;
}

export function ActiveFocusBar() {
  const [focus, setFocus] = useState<ActiveFocusState | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => {
      setFocus(readActiveFocus());
      setNow(Date.now());
    };
    const t = setTimeout(sync, 0);
    window.addEventListener("selfos:focus-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(t);
      window.removeEventListener("selfos:focus-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!focus?.running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [focus?.running]);

  if (!focus) return null;

  const liveMs =
    focus.elapsedMs + (focus.running && focus.startedAt > 0 && now > 0 ? Math.max(0, now - focus.startedAt) : 0);

  function togglePause() {
    if (!focus) return;
    const updated: ActiveFocusState = focus.running
      ? {
          ...focus,
          running: false,
          elapsedMs: liveMs,
          startedAt: 0,
        }
      : {
          ...focus,
          running: true,
          startedAt: Date.now(),
        };
    try {
      localStorage.setItem(ACTIVE_FOCUS_KEY, JSON.stringify(updated));
    } catch {}
    setFocus(updated);
    setNow(Date.now());
  }

  async function logAndStop(completeTask: boolean) {
    if (!focus || busy) return;
    setBusy(true);
    const minutes = Math.max(1, Math.round(liveMs / 60000));
    try {
      await fetch("/api/time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: focus.title,
          category: "work",
          durationMinutes: minutes,
        }),
      });
      if (completeTask && focus.taskId) {
        await fetch(`/api/tasks/${focus.taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ completed: true }),
        });
      }
      clearActiveFocus();
      window.dispatchEvent(new CustomEvent("selfos:refresh"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-2xl border border-[#7b7bff]/40 bg-card/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "h-2.5 w-2.5 shrink-0 rounded-full",
              focus.running ? "animate-pulse bg-emerald-400" : "bg-amber-400"
            )}
          />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {focus.running ? "Working now" : "Paused"}
            </p>
            <p className="truncate text-sm font-medium">{focus.title}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold tabular-nums text-[#a5a5ff]">{formatClock(liveMs)}</span>
          <Button size="sm" variant="outline" onClick={togglePause} className="h-7 px-2.5 text-xs">
            {focus.running ? "Pause" : "Resume"}
          </Button>
          {focus.taskId && (
            <Button
              size="sm"
              onClick={() => logAndStop(true)}
              disabled={busy}
              className="h-7 px-2.5 text-xs"
            >
              {busy ? "..." : "Complete"}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => logAndStop(false)}
            disabled={busy}
            className="h-7 px-2.5 text-xs"
          >
            Log & Stop
          </Button>
          <button
            type="button"
            onClick={clearActiveFocus}
            title="Discard active timer"
            className="cursor-pointer px-1 text-xs text-muted-foreground hover:text-red-400"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
