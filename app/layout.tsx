import "./globals.css";
import { type ReactNode } from "react";
import { type Metadata } from "next";
import { AppShell } from "./components/app-shell";

export const metadata: Metadata = {
  title: "SelfOS",
  description: "Personal OS for tasks, focus timers, goals, habits, learning, and finance",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-foreground antialiased selection:bg-[#7b7bff]/30 selection:text-foreground">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
