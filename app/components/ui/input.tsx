import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", placeholder, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "block w-full rounded-md border-gray-300 shadow-sm focus:border-primary focus:ring-primary-500 disabled:opacity-50 disabled:pointer-events-none",
        className,
      )}
      {...props}
      ref={ref}
      placeholder={placeholder}
    />
  );
});

Input.displayName = "Input";