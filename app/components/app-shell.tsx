"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { clearCache, readCache, writeCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { ConfirmProvider } from "./confirm-dialog";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Today", key: "1" },
  { href: "/tasks", label: "Focus", key: "2" },
  { href: "/habits", label: "Habits", key: "3" },
  { href: "/goals", label: "Goals", key: "4" },
  { href: "/learning", label: "Learning", key: "5" },
  { href: "/finance", label: "Money", key: "6" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, refetch } = authClient.useSession();
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const verifier = url.searchParams.get("neon_auth_session_verifier");
    if (!verifier) return;

    fetch(`/api/auth/get-session?neon_auth_session_verifier=${encodeURIComponent(verifier)}`, {
      credentials: "include",
    })
      .then(() => refetch())
      .finally(() => {
        url.searchParams.delete("neon_auth_session_verifier");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      });
  }, [pathname, refetch]);

  useEffect(() => {
    if (!session?.user || pathname.startsWith("/login")) return;
    if (readCache("__prefetched__")) return;
    writeCache("__prefetched__", true);

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    const warm = (key: string, url: string) => {
      if (readCache(key)) return;
      fetch(url, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : undefined))
        .then((data) => {
          if (data !== undefined && !readCache(key)) writeCache(key, data);
        })
        .catch(() => {});
    };

    warm("dashboard", `/api/dashboard?today=${today}`);
    warm("tasks", "/api/tasks");
    warm("time", "/api/time");
    warm("habits", "/api/habits");
    warm("goals", "/api/goals");
    warm("learning", "/api/learning");
    warm("finance", "/api/finance");
  }, [session?.user, pathname]);

  useEffect(() => {
    if (pathname.startsWith("/login")) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setShowShortcuts(false);
        window.dispatchEvent(new CustomEvent("selfos:escape"));
        return;
      }

      if (isTyping) return;

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }

      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("selfos:new"));
        return;
      }

      const match = NAV_ITEMS.find((item) => item.key === e.key);
      if (match) {
        e.preventDefault();
        router.push(match.href);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, router]);

  if (pathname.startsWith("/login")) {
    return <ConfirmProvider>{children}</ConfirmProvider>;
  }

  async function handleSignOut() {
    clearCache();
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <ConfirmProvider>
      <div className="min-h-screen bg-background text-foreground lg:flex">
      <aside className="flex flex-col border-b border-border bg-background lg:w-56 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex h-14 items-center justify-between px-4 lg:h-16 lg:px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-xs font-bold text-background">
              S
            </span>
            SelfOS
          </Link>
          <div className="lg:hidden">
            {session?.user ? (
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            ) : (
              <Link href="/login" className="text-xs font-medium text-foreground/80 hover:text-foreground">
                Sign in
              </Link>
            )}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:gap-0.5 lg:px-3 lg:pb-4">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-secondary font-medium text-foreground"
                    : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                )}
              >
                <span>{item.label}</span>
                <kbd className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:inline">
                  {item.key}
                </kbd>
              </Link>
            );
          })}
        </nav>
        <div className="hidden border-t border-border p-3 lg:block">
          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            className="mb-2 flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
          >
            <span>Shortcuts</span>
            <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">?</kbd>
          </button>
          {session?.user ? (
            <div className="space-y-2">
              <div className="px-2">
                <p className="truncate text-xs font-medium text-foreground">{session.user.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{session.user.email}</p>
              </div>
              <Button variant="outline" size="sm" className="w-full" onClick={handleSignOut}>
                Sign out
              </Button>
            </div>
          ) : (
            <Link href="/login" className="block">
              <Button variant="outline" size="sm" className="w-full">
                Sign in
              </Button>
            </Link>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>

      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="cursor-pointer rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Esc
              </button>
            </div>
            <div className="space-y-2 text-sm">
              {NAV_ITEMS.map((item) => (
                <div key={item.href} className="flex items-center justify-between">
                  <span className="text-foreground/90">Go to {item.label}</span>
                  <kbd className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-xs">{item.key}</kbd>
                </div>
              ))}
              <div className="my-2 border-t border-border" />
              <div className="flex items-center justify-between">
                <span className="text-foreground/90">New item on current page</span>
                <kbd className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-xs">N</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-foreground/90">Close form / dialog</span>
                <kbd className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-xs">Esc</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-foreground/90">Toggle this guide</span>
                <kbd className="rounded border border-border bg-secondary px-2 py-0.5 font-mono text-xs">?</kbd>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </ConfirmProvider>
  );
}
