"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardContent } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { PageSkeleton } from "../components/page-skeleton";
import { useConfirm } from "../components/confirm-dialog";
import { readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

type TaskPriority = "low" | "medium" | "high" | "urgent";
type ViewTab = "today" | "upcoming" | "all" | "completed" | "sessions";
type TimerMode = "pomodoro" | "stopwatch";
type PomoPreset = "focus" | "short_break" | "long_break";

interface TaskItem {
  id: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  due: string;
  project: string;
  completed: boolean;
}

interface TimeEntry {
  id: string;
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: "bg-white/[0.06] text-zinc-400",
  medium: "bg-[#7b7bff]/15 text-[#a5a5ff]",
  high: "bg-amber-400/15 text-amber-300",
  urgent: "bg-red-400/15 text-red-300",
};

const POMO_MINUTES: Record<PomoPreset, { label: string; minutes: number }> = {
  focus: { label: "25m", minutes: 25 },
  short_break: { label: "5m break", minutes: 5 },
  long_break: { label: "15m break", minutes: 15 },
};

function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatMinutes(total: number): string {
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function getNowMs(): number {
  return Date.now();
}

export default function TasksPage() {
  const confirm = useConfirm();
  const cachedTasks = readCache<TaskItem[]>("tasks");
  const cachedEntries = readCache<TimeEntry[]>("time");
  const [todayKey, setTodayKey] = useState("");
  const [tasks, setTasks] = useState<TaskItem[]>(cachedTasks ?? []);
  const [entries, setEntries] = useState<TimeEntry[]>(cachedEntries ?? []);
  const [tab, setTab] = useState<ViewTab>("today");
  const [loading, setLoading] = useState(!cachedTasks && !cachedEntries);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const taskInputRef = useRef<HTMLInputElement | null>(null);

  // Add Task form
  const [title, setTitle] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [project, setProject] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  // Expanded task notes editor
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null);

  // Focus Timer (Pomodoro + Stopwatch)
  const [mode, setMode] = useState<TimerMode>("pomodoro");
  const [pomoPreset, setPomoPreset] = useState<PomoPreset>("focus");
  const [customMinutes, setCustomMinutes] = useState("25");
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [focusTitle, setFocusTitle] = useState("");
  const [focusCategory, setFocusCategory] = useState("work");
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [tickMs, setTickMs] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const sessionStartRef = useRef<Date | null>(null);

  // Manual session log
  const [showManual, setShowManual] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualCategory, setManualCategory] = useState("work");
  const [manualMinutes, setManualMinutes] = useState("30");

  useEffect(() => {
    Promise.all([
      fetch("/api/tasks", { credentials: "include" }),
      fetch("/api/time", { credentials: "include" }),
    ])
      .then(async ([tasksRes, timeRes]) => {
        const today = toDateKey(new Date());
        setTodayKey(today);
        setDueDate(today);
        if (tasksRes.status === 401 || timeRes.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!tasksRes.ok || !timeRes.ok) throw new Error("Failed to load tasks & focus data");
        const nextTasks: TaskItem[] = await tasksRes.json();
        const nextEntries: TimeEntry[] = await timeRes.json();
        writeCache("tasks", nextTasks);
        writeCache("time", nextEntries);
        setTasks(nextTasks);
        setEntries(nextEntries);
      })
      .catch((err) => {
        if (!cachedTasks) setError(err instanceof Error ? err.message : "Failed to load data");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) writeCache("tasks", tasks);
  }, [tasks, loading]);

  useEffect(() => {
    if (!loading) writeCache("time", entries);
  }, [entries, loading]);

  const targetMs = Math.max(1, Number(customMinutes) || 25) * 60000;
  const totalElapsedMs = elapsedMs + tickMs;

  const logSession = useCallback(
    async (sessionTitle: string, sessionCategory: string, start: Date, end: Date, durationMinutes: number) => {
      setError(null);
      const res = await fetch("/api/time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: sessionTitle.trim() || "Focus session",
          category: sessionCategory,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          durationMinutes: Math.max(1, Math.round(durationMinutes)),
        }),
      });
      if (!res.ok) {
        setError("Could not save focus session.");
        return;
      }
      const created: TimeEntry = await res.json();
      setEntries((prev) => [created, ...prev]);
      setNotice(`Logged "${created.title}" (${created.durationMinutes} min)`);
    },
    []
  );

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      if (!startedAtRef.current) return;
      const delta = Date.now() - startedAtRef.current;
      setTickMs(delta);

      if (mode === "pomodoro" && elapsedMs + delta >= targetMs) {
        clearInterval(interval);
        const end = new Date();
        const start = sessionStartRef.current ?? new Date(end.getTime() - targetMs);
        const mins = Math.round(targetMs / 60000);
        const label =
          focusTitle.trim() || (pomoPreset === "focus" ? "Focus session" : POMO_MINUTES[pomoPreset].label);
        const cat = pomoPreset === "focus" ? focusCategory : "break";

        setRunning(false);
        setElapsedMs(0);
        setTickMs(0);
        startedAtRef.current = null;
        sessionStartRef.current = null;

        void logSession(label, cat, start, end, mins);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [running, mode, elapsedMs, targetMs, focusTitle, focusCategory, pomoPreset, logSession]);

  function startTimer(overrideTitle?: string) {
    setNotice(null);
    if (overrideTitle !== undefined) setFocusTitle(overrideTitle);
    if (!sessionStartRef.current) sessionStartRef.current = new Date();
    startedAtRef.current = Date.now();
    setTickMs(0);
    setRunning(true);
  }

  function pauseTimer() {
    if (!startedAtRef.current) return;
    setElapsedMs((prev) => prev + (Date.now() - startedAtRef.current!));
    startedAtRef.current = null;
    setTickMs(0);
    setRunning(false);
  }

  function resetTimer() {
    setRunning(false);
    setElapsedMs(0);
    setTickMs(0);
    startedAtRef.current = null;
    sessionStartRef.current = null;
    setActiveTaskId(null);
  }

  async function stopAndLog() {
    const finalMs =
      running && startedAtRef.current ? elapsedMs + (getNowMs() - startedAtRef.current) : elapsedMs;
    const end = new Date();
    const start = sessionStartRef.current ?? new Date(end.getTime() - finalMs);
    const mins = Math.max(1, Math.round(finalMs / 60000));
    const label = focusTitle.trim() || (mode === "pomodoro" ? POMO_MINUTES[pomoPreset].label : "Focus session");
    const cat = mode === "pomodoro" && pomoPreset !== "focus" ? "break" : focusCategory;
    resetTimer();
    if (finalMs >= 1000) await logSession(label, cat, start, end, mins);
  }

  function focusOnTask(task: TaskItem) {
    resetTimer();
    setActiveTaskId(task.id);
    setFocusTitle(task.title);
    setFocusCategory("work");
    setMode("pomodoro");
    setPomoPreset("focus");
    setCustomMinutes("25");
    sessionStartRef.current = new Date();
    startedAtRef.current = getNowMs();
    setRunning(true);
    setNotice(null);
  }

  function selectPomoPreset(preset: PomoPreset) {
    resetTimer();
    setPomoPreset(preset);
    setCustomMinutes(String(POMO_MINUTES[preset].minutes));
  }

  useEffect(() => {
    function onNew() {
      if (tab === "sessions") setTab("today");
      setTimeout(() => taskInputRef.current?.focus(), 0);
    }
    function onEscape() {
      taskInputRef.current?.blur();
      (document.activeElement as HTMLElement | null)?.blur();
      setShowDetails(false);
      setShowManual(false);
      setExpandedTaskId(null);
    }
    window.addEventListener("selfos:new", onNew);
    window.addEventListener("selfos:escape", onEscape);
    return () => {
      window.removeEventListener("selfos:new", onNew);
      window.removeEventListener("selfos:escape", onEscape);
    };
  }, [tab]);

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setError(null);

    const effectiveDue = tab === "today" ? dueDate || todayKey : dueDate;
    const payload = { title: trimmed, notes: taskNotes.trim(), priority, due: effectiveDue || "", project: project.trim() };
    const tempId = `temp-${Date.now()}`;
    const optimistic: TaskItem = { id: tempId, ...payload, completed: false };

    setTasks((prev) => [optimistic, ...prev]);
    setTitle("");
    setTaskNotes("");
    setProject("");

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Could not add task.");
      const created: TaskItem = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === tempId ? created : t)));
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      setError("Could not add task.");
    }
  }

  async function toggleTask(task: TaskItem) {
    setError(null);
    const next = !task.completed;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, completed: next } : t)));
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ completed: next }),
    });
    if (!res.ok) {
      setError("Could not update task.");
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t)));
    }
  }

  async function saveTaskNotes(task: TaskItem) {
    setError(null);
    const nextNotes = draftNotes[task.id] ?? task.notes;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, notes: nextNotes } : t)));
    setSavedTaskId(task.id);
    setTimeout(() => setSavedTaskId((cur) => (cur === task.id ? null : cur)), 1500);
    if (task.id.startsWith("temp-")) return;
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ notes: nextNotes }),
      });
      if (!res.ok) throw new Error("Could not save notes.");
    } catch {
      setError("Could not save notes.");
    }
  }

  function toggleTaskNotes(task: TaskItem) {
    if (expandedTaskId === task.id) {
      setExpandedTaskId(null);
      return;
    }
    setExpandedTaskId(task.id);
    setDraftNotes((prev) => ({ ...prev, [task.id]: prev[task.id] ?? task.notes }));
  }

  async function deleteTask(id: string) {
    const target = tasks.find((t) => t.id === id);
    if (!(await confirm("Delete this task?", target ? `"${target.title}" will be permanently removed.` : undefined))) {
      return;
    }
    setError(null);
    const snapshot = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (id.startsWith("temp-")) return;
    try {
      const res = await fetch(`/api/tasks/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Could not delete task.");
    } catch {
      setTasks(snapshot);
      setError("Could not delete task.");
    }
  }

  async function handleManualAdd(e: FormEvent) {
    e.preventDefault();
    const mins = Math.max(1, Number(manualMinutes) || 0);
    const end = new Date();
    const start = new Date(end.getTime() - mins * 60000);
    await logSession(manualTitle || "Manual session", manualCategory, start, end, mins);
    setManualTitle("");
    setManualMinutes("30");
    setShowManual(false);
  }

  async function deleteEntry(id: string) {
    const target = entries.find((e) => e.id === id);
    if (!(await confirm("Delete this session?", target ? `"${target.title}" will be permanently removed.` : undefined))) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/time/${id}`, { method: "DELETE", credentials: "include" });
    if (!res.ok) {
      setError("Could not delete session.");
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }

  const displaySeconds =
    mode === "pomodoro"
      ? Math.ceil(Math.max(0, targetMs - totalElapsedMs) / 1000)
      : Math.floor(totalElapsedMs / 1000);
  const progressPct = mode === "pomodoro" ? Math.min(100, Math.round((totalElapsedMs / targetMs) * 100)) : 0;

  const minutesByTitle = new Map<string, number>();
  for (const entry of entries) {
    const key = entry.title.trim().toLowerCase();
    minutesByTitle.set(key, (minutesByTitle.get(key) ?? 0) + entry.durationMinutes);
  }

  const todayMinutes = todayKey
    ? entries
        .filter((e) => e.startTime && toDateKey(new Date(e.startTime)) === todayKey)
        .reduce((sum, e) => sum + e.durationMinutes, 0)
    : 0;

  const counts = {
    today: tasks.filter((t) => !t.completed && (!t.due || (todayKey && t.due <= todayKey))).length,
    upcoming: tasks.filter((t) => !t.completed && todayKey && t.due > todayKey).length,
    all: tasks.filter((t) => !t.completed).length,
    completed: tasks.filter((t) => t.completed).length,
    sessions: entries.length,
  };

  const visibleTasks = tasks.filter((t) => {
    if (tab === "completed") return t.completed;
    if (tab === "sessions") return false;
    if (t.completed) return false;
    if (tab === "today") return !t.due || (todayKey ? t.due <= todayKey : true);
    if (tab === "upcoming") return Boolean(todayKey && t.due && t.due > todayKey);
    return true;
  });

  if (loading) {
    return <PageSkeleton title="Tasks & Focus" />;
  }

  if (unauthorized) {
    return (
      <Card className="max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Sign in to manage Tasks & Focus</h1>
          <p className="text-sm text-muted-foreground">
            Your tasks, Pomodoro sessions, and focus logs are saved securely to your account in Neon.
          </p>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs font-medium text-emerald-300">
          {notice}
        </p>
      )}

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tasks & Focus</h1>
        <p className="text-sm text-muted-foreground">
          {counts.all} open · {formatMinutes(todayMinutes)} focused today
        </p>
      </div>

      {/* Compact Focus Timer */}
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md bg-secondary p-0.5">
              {(["pomodoro", "stopwatch"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    resetTimer();
                    setMode(m);
                  }}
                  className={cn(
                    "cursor-pointer rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors",
                    mode === m ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>

            {mode === "pomodoro" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(POMO_MINUTES) as PomoPreset[]).map((preset) => (
                  <Button
                    key={preset}
                    variant={pomoPreset === preset ? "primary" : "outline"}
                    size="sm"
                    onClick={() => selectPomoPreset(preset)}
                  >
                    {POMO_MINUTES[preset].label}
                  </Button>
                ))}
                <Input
                  type="number"
                  min="1"
                  max="180"
                  disabled={running}
                  aria-label="Custom minutes"
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="h-8 w-14 text-center text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="grid flex-1 gap-2 sm:grid-cols-[1fr_110px]">
              <Input
                value={focusTitle}
                onChange={(e) => setFocusTitle(e.target.value)}
                placeholder="Focus on a task or pick one below..."
              />
              <Select value={focusCategory} onChange={(e) => setFocusCategory(e.target.value)}>
                <option value="work">Work</option>
                <option value="study">Study</option>
                <option value="personal">Personal</option>
                <option value="break">Break</option>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="font-mono text-2xl font-bold tabular-nums">{formatClock(displaySeconds)}</span>
              <div className="flex gap-1.5">
                {running ? (
                  <Button size="sm" variant="secondary" onClick={pauseTimer}>Pause</Button>
                ) : (
                  <Button size="sm" onClick={() => startTimer()}>{totalElapsedMs > 0 ? "Resume" : "Start"}</Button>
                )}
                <Button size="sm" variant="outline" disabled={totalElapsedMs < 1000} onClick={stopAndLog}>
                  Log
                </Button>
                <Button size="sm" variant="outline" disabled={!running && totalElapsedMs === 0} onClick={resetTimer}>
                  Reset
                </Button>
              </div>
            </div>
          </div>

          {mode === "pomodoro" && totalElapsedMs > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {([
          { id: "today", label: "Today" },
          { id: "upcoming", label: "Upcoming" },
          { id: "all", label: "All Open" },
          { id: "completed", label: "Completed" },
          { id: "sessions", label: "Sessions" },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "shrink-0 cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === item.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>

      {/* Tasks Tabs */}
      {tab !== "sessions" && (
        <>
          <Card>
            <CardContent className="p-4">
              <form onSubmit={handleAddTask} className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    ref={taskInputRef}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Quick add a task and press Enter... (N)"
                    required
                  />
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowDetails((v) => !v)} className="h-9 shrink-0">
                    {showDetails ? "Less" : "Options"}
                  </Button>
                  <Button type="submit" className="shrink-0">Add</Button>
                </div>
                {showDetails && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">Priority</label>
                      <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </Select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">Due date</label>
                      <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">Project (optional)</label>
                      <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="e.g., Work, Home" />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">Notes (optional)</label>
                      <textarea
                        rows={2}
                        value={taskNotes}
                        onChange={(e) => setTaskNotes(e.target.value)}
                        placeholder="Details, links, subtasks..."
                        className="block w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                      />
                    </div>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {visibleTasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {tab === "today"
                ? "All clear for today."
                : tab === "upcoming"
                  ? "No upcoming scheduled tasks."
                  : tab === "completed"
                    ? "No completed tasks yet."
                    : "No open tasks. Add one above."}
            </p>
          ) : (
            <div className="space-y-2">
              {visibleTasks.map((task) => {
                const overdue = !task.completed && todayKey && task.due && task.due < todayKey;
                const isActive = activeTaskId === task.id && (running || totalElapsedMs > 0);
                const loggedMins = minutesByTitle.get(task.title.trim().toLowerCase()) ?? 0;
                const isExpanded = expandedTaskId === task.id;
                const noteVal = draftNotes[task.id] ?? task.notes;
                return (
                  <Card key={task.id} className={isActive ? "border-[#8b8bff]/60 ring-1 ring-[#8b8bff]/25" : undefined}>
                    <div className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={() => toggleTask(task)}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-[#8b8bff]"
                          />
                          <button
                            type="button"
                            onClick={() => toggleTaskNotes(task)}
                            className="min-w-0 flex-1 cursor-pointer text-left"
                          >
                            <p className={cn("truncate text-sm", task.completed ? "text-muted-foreground line-through" : "font-medium")}>
                              {task.title}
                            </p>
                            {(task.project || task.due || loggedMins > 0 || (task.notes && !isExpanded)) && (
                              <p className={cn("truncate text-xs", overdue ? "font-medium text-red-400" : "text-muted-foreground")}>
                                {task.due ? `${overdue ? "Overdue · " : "Due "}${task.due}` : ""}
                                {task.due && task.project ? " · " : ""}
                                {task.project}
                                {(task.due || task.project) && loggedMins > 0 ? " · " : ""}
                                {loggedMins > 0 ? `${formatMinutes(loggedMins)} logged` : ""}
                                {(task.due || task.project || loggedMins > 0) && task.notes && !isExpanded ? " · " : ""}
                                {task.notes && !isExpanded ? "Has notes" : ""}
                              </p>
                            )}
                          </button>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", PRIORITY_STYLES[task.priority])}>
                            {task.priority}
                          </span>
                          <Button variant="outline" size="sm" onClick={() => toggleTaskNotes(task)}>
                            {isExpanded ? "Close" : "Notes"}
                          </Button>
                          {!task.completed && isActive ? (
                            <>
                              <span className="font-mono text-sm font-semibold tabular-nums text-[#a5a5ff]">
                                {formatClock(displaySeconds)}
                              </span>
                              {running ? (
                                <Button variant="secondary" size="sm" onClick={pauseTimer}>Pause</Button>
                              ) : (
                                <Button size="sm" onClick={() => startTimer()}>Resume</Button>
                              )}
                              <Button variant="outline" size="sm" onClick={stopAndLog}>Log</Button>
                            </>
                          ) : (
                            !task.completed && (
                              <Button variant="secondary" size="sm" onClick={() => focusOnTask(task)}>
                                Focus
                              </Button>
                            )
                          )}
                          <Button variant="outline" size="sm" onClick={() => deleteTask(task.id)}>
                            Delete
                          </Button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="space-y-2.5 border-t border-border pt-3">
                          <textarea
                            rows={3}
                            value={noteVal}
                            onChange={(e) => setDraftNotes((prev) => ({ ...prev, [task.id]: e.target.value }))}
                            placeholder="Add notes, links, or checklist details..."
                            autoFocus
                            className="block w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                          />
                          <div className="flex items-center gap-3">
                            <Button size="sm" onClick={() => saveTaskNotes(task)}>
                              Save Notes
                            </Button>
                            {savedTaskId === task.id && (
                              <span className="text-xs font-medium text-emerald-400">Saved</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Sessions Tab */}
      {tab === "sessions" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Today: <span className="font-semibold text-foreground">{formatMinutes(todayMinutes)}</span>
            </p>
            <Button variant="outline" size="sm" onClick={() => setShowManual((v) => !v)}>
              {showManual ? "Cancel" : "+ Manual Log"}
            </Button>
          </div>

          {showManual && (
            <Card>
              <CardContent className="pt-5">
                <form onSubmit={handleManualAdd} className="grid gap-3 sm:grid-cols-3">
                  <Input
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Session title"
                    required
                  />
                  <Select value={manualCategory} onChange={(e) => setManualCategory(e.target.value)}>
                    <option value="work">Work</option>
                    <option value="study">Study</option>
                    <option value="personal">Personal</option>
                    <option value="break">Break</option>
                  </Select>
                  <Input
                    type="number"
                    min="1"
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)}
                    placeholder="Minutes"
                    required
                  />
                  <div className="sm:col-span-3">
                    <Button type="submit" size="sm">Log Session</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No focus sessions logged yet. Start the timer above!</p>
          ) : (
            <div className="space-y-2">
              {entries.map((entry) => (
                <Card key={entry.id}>
                  <div className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{entry.title}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="capitalize">{entry.category}</span>
                        {entry.startTime ? ` · ${new Date(entry.startTime).toLocaleString()}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-semibold">{formatMinutes(entry.durationMinutes)}</span>
                      <Button variant="outline" size="sm" onClick={() => deleteEntry(entry.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
