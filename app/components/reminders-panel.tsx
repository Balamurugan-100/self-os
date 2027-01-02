"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export interface CustomReminder {
  id: string;
  title: string;
  time: string; // HH:MM
  repeat: "daily" | "once";
  enabled: boolean;
  lastFiredDate?: string;
}

interface SmartReminder {
  id: string;
  kind: "bill" | "overdue" | "streak" | "anomaly" | "focus" | "checkin";
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  href: string;
  targetType?: "task" | "habit";
  targetId?: string;
}

const REMINDERS_KEY = "selfos:reminders:v1";
const DISMISSED_KEY = "selfos:dismissed-alerts:v1";

const SEVERITY_DOT: Record<SmartReminder["severity"], string> = {
  high: "bg-red-400",
  medium: "bg-amber-400",
  low: "bg-[#7b7bff]",
};

function readReminders(): CustomReminder[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(REMINDERS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeReminders(items: CustomReminder[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(items));
  } catch {}
}

function readDismissed(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids.slice(-50)));
  } catch {}
}

function localDateKey(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function localHHMM(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function BellIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

export function RemindersCenter() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"alerts" | "custom">("alerts");
  const [reminders, setReminders] = useState<CustomReminder[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [smartAlerts, setSmartAlerts] = useState<SmartReminder[]>([]);
  const [permission, setPermission] = useState<string>("default");

  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("09:00");
  const [newRepeat, setNewRepeat] = useState<"daily" | "once">("daily");

  // Load client-only state safely in effect (avoids Next.js prerender mismatches)
  useEffect(() => {
    const sync = () => {
      setReminders(readReminders());
      setDismissed(readDismissed());
      if (typeof Notification !== "undefined") setPermission(Notification.permission);
      const cached = readCache<{ intelligence?: { reminders?: SmartReminder[] } }>("dashboard");
      if (cached?.intelligence?.reminders) setSmartAlerts(cached.intelligence.reminders);
    };
    const t = setTimeout(sync, 0);
    return () => clearTimeout(t);
  }, []);

  // Re-read smart alerts whenever drawer opens
  useEffect(() => {
    if (!open) return;
    const cached = readCache<{ intelligence?: { reminders?: SmartReminder[] } }>("dashboard");
    const alerts = cached?.intelligence?.reminders ?? [];
    const t = setTimeout(() => setSmartAlerts(alerts), 0);
    return () => clearTimeout(t);
  }, [open]);

  // Live 30s scheduler for custom browser notifications
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const nowDate = localDateKey();
      const nowTime = localHHMM();
      const current = readReminders();
      let changed = false;

      const updated = current.map((r) => {
        if (!r.enabled || r.time !== nowTime || r.lastFiredDate === nowDate) return r;
        try {
          new Notification("SelfOS Reminder", {
            body: r.title,
            tag: r.id,
          });
        } catch {}
        changed = true;
        return {
          ...r,
          lastFiredDate: nowDate,
          enabled: r.repeat === "once" ? false : r.enabled,
        };
      });

      if (changed) {
        writeReminders(updated);
        setReminders(updated);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  async function requestPermission() {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      new Notification("SelfOS Notifications Enabled", {
        body: "You'll receive timely reminders for your habits, bills, and focus blocks.",
      });
    }
  }

  function addReminder(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const item: CustomReminder = {
      id: `${Date.now()}`,
      title,
      time: newTime || "09:00",
      repeat: newRepeat,
      enabled: true,
    };
    const next = [item, ...reminders];
    writeReminders(next);
    setReminders(next);
    setNewTitle("");
  }

  function toggleReminder(id: string) {
    const next = reminders.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
    writeReminders(next);
    setReminders(next);
  }

  function deleteReminder(id: string) {
    const next = reminders.filter((r) => r.id !== id);
    writeReminders(next);
    setReminders(next);
  }

  function markReminderDone(id: string) {
    const today = localDateKey();
    const next = reminders.map((r) =>
      r.id === id
        ? { ...r, lastFiredDate: today, enabled: r.repeat === "once" ? false : r.enabled }
        : r
    );
    writeReminders(next);
    setReminders(next);
  }

  async function completeSmartAlert(alert: SmartReminder) {
    try {
      if (alert.targetType === "task" && alert.targetId) {
        await fetch(`/api/tasks/${alert.targetId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ completed: true }),
        });
      } else if (alert.targetType === "habit" && alert.targetId) {
        await fetch(`/api/habits/${alert.targetId}/toggle`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ date: localDateKey() }),
        });
      }
      dismissAlert(alert.id);
      window.dispatchEvent(new CustomEvent("selfos:refresh"));
    } catch {}
  }

  function dismissAlert(id: string) {
    const next = [...new Set([...dismissed, id])];
    writeDismissed(next);
    setDismissed(next);
  }

  function markAllRead() {
    const next = [...new Set([...dismissed, ...smartAlerts.map((a) => a.id)])];
    writeDismissed(next);
    setDismissed(next);
  }

  const visibleAlerts = smartAlerts.filter((a) => !dismissed.includes(a.id));
  const unreadCount = visibleAlerts.length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Notifications and reminders"
        className="relative flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
      >
        <span className="flex items-center gap-2">
          <BellIcon />
          <span>Reminders</span>
        </span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[#7b7bff] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold">Notifications & Reminders</h2>
                <p className="text-[11px] text-muted-foreground">Smart alerts + scheduled local reminders</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>

            {/* Browser permission bar */}
            <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/30 px-5 py-2.5 text-xs">
              <span className="text-muted-foreground">
                Browser push:{" "}
                <strong className={permission === "granted" ? "text-emerald-400" : "text-foreground"}>
                  {permission === "granted" ? "Enabled" : permission === "denied" ? "Blocked" : "Off"}
                </strong>
              </span>
              {permission !== "granted" && permission !== "denied" && (
                <Button size="sm" variant="outline" onClick={requestPermission} className="h-7 px-2.5 text-xs">
                  Enable
                </Button>
              )}
              {permission === "granted" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => new Notification("SelfOS Test", { body: "Reminders are working!" })}
                  className="h-7 px-2.5 text-xs"
                >
                  Test
                </Button>
              )}
            </div>

            {/* Tabs */}
            <div className="flex border-b border-border px-5 pt-2">
              <button
                type="button"
                onClick={() => setTab("alerts")}
                className={cn(
                  "cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                  tab === "alerts" ? "border-[#7b7bff] text-foreground" : "border-transparent text-muted-foreground"
                )}
              >
                Smart Alerts ({visibleAlerts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("custom")}
                className={cn(
                  "cursor-pointer border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                  tab === "custom" ? "border-[#7b7bff] text-foreground" : "border-transparent text-muted-foreground"
                )}
              >
                Custom ({reminders.length})
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {tab === "alerts" ? (
                <div className="space-y-3">
                  {visibleAlerts.length > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Mark all read
                      </button>
                    </div>
                  )}
                  {visibleAlerts.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      All caught up — no active smart alerts.
                    </p>
                  ) : (
                    visibleAlerts.map((a) => (
                      <div key={a.id} className="rounded-xl border border-border bg-secondary/20 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", SEVERITY_DOT[a.severity])} />
                            <div>
                              <p className="text-xs font-semibold">{a.title}</p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">{a.detail}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => dismissAlert(a.id)}
                            className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                          >
                            Dismiss
                          </button>
                        </div>
                        <div className="mt-2.5 flex items-center justify-end gap-3">
                          {a.targetId && (a.targetType === "task" || a.targetType === "habit") && (
                            <button
                              type="button"
                              onClick={() => completeSmartAlert(a)}
                              className="cursor-pointer rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
                            >
                              ✓ Mark complete
                            </button>
                          )}
                          <Link
                            href={a.href}
                            onClick={() => setOpen(false)}
                            className="text-[11px] font-medium text-[#7b7bff] hover:underline"
                          >
                            Open →
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <form onSubmit={addReminder} className="space-y-2 rounded-xl border border-border p-3">
                    <Input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Reminder label (e.g. Take walk, Log spend)…"
                    />
                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                        className="w-32"
                      />
                      <select
                        value={newRepeat}
                        onChange={(e) => setNewRepeat(e.target.value as "daily" | "once")}
                        className="h-9 flex-1 rounded-md border border-border bg-background px-2 text-xs"
                      >
                        <option value="daily">Daily</option>
                        <option value="once">Once</option>
                      </select>
                      <Button type="submit" size="sm" disabled={!newTitle.trim()}>
                        Add
                      </Button>
                    </div>
                  </form>

                  {reminders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No custom reminders yet. Add one above!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {reminders.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className={cn("truncate text-xs font-medium", !r.enabled ? "text-muted-foreground line-through" : undefined)}>
                              {r.title}
                            </p>
                            <p className="text-[11px] tabular-nums text-muted-foreground">
                              {r.time} · {r.repeat}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => markReminderDone(r.id)}
                              className="cursor-pointer rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                            >
                              ✓ Done
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleReminder(r.id)}
                              className={cn(
                                "cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                r.enabled
                                  ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-300"
                                  : "border-border text-muted-foreground"
                              )}
                            >
                              {r.enabled ? "On" : "Off"}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteReminder(r.id)}
                              className="cursor-pointer text-[11px] text-muted-foreground hover:text-red-400"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
