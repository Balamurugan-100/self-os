import "./globals.css";
import { type ReactNode } from "react";
import { type Metadata } from "next";
import { AppShell } from "./components/app-shell";

export const metadata: Metadata = {
  title: "Things Portal",
  description: "Personal portal for tasks, focus timers, goals, habits, learning, and finance",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
