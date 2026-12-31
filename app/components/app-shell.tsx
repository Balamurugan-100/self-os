"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Today" },
  { href: "/tasks", label: "Focus" },
  { href: "/habits", label: "Habits" },
  { href: "/goals", label: "Goals" },
  { href: "/learning", label: "Learning" },
  { href: "/finance", label: "Money" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, refetch } = authClient.useSession();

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

  if (pathname === "/login") {
    return <>{children}</>;
  }

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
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
              <Link href="/login" className="text-xs font-medium text-muted-foreground hover:text-foreground">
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
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors",
                  active
                    ? "bg-secondary font-medium text-foreground"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden border-t border-border p-3 lg:block">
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
    </div>
  );
}
