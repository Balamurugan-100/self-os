import * as React from "react";

export function cn(...classes: (string | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}