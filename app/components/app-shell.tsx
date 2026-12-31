"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/tasks", label: "Tasks" },
  { href: "/time", label: "Time" },
  { href: "/goals", label: "Goals" },
  { href: "/reading", label: "Reading" },
  { href: "/learning", label: "Learning" },
  { href: "/finance", label: "Finance" },
  { href: "/health", label: "Health" },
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
      <aside className="flex flex-col border-b border-border bg-card lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex h-14 items-center justify-between px-4 lg:h-16 lg:px-5">
          <Link href="/dashboard" className="text-lg font-bold tracking-tight text-foreground">
            Things Portal
          </Link>
          <div className="lg:hidden">
            {session?.user ? (
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                Sign out
              </Button>
            ) : (
              <Link href="/login" className="text-xs font-medium text-primary hover:underline">
                Sign in
              </Link>
            )}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:px-3 lg:pb-4">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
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
                <p className="truncate text-sm font-medium">{session.user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{session.user.email}</p>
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
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
