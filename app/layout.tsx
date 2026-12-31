import "./globals.css";
import { type ReactNode } from "react";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Things Portal - Track Reading, Learning, Finance, Health, Time, Tasks & Goals",
  description: "A personal portal to track all aspects of your life",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}