import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "outline" | "destructive" | "link";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "default" | "sm" | "lg" | "icon";
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, children, variant = "primary", size = "default", type = "button", ...props }, ref) => {
    const variantClasses: Record<ButtonVariant, string> = {
      primary: "bg-primary text-primary-foreground hover:bg-primary/90",
      secondary: "bg-secondary text-secondary-foreground border border-border hover:bg-white/[0.08]",
      outline: "border border-input bg-transparent text-foreground hover:bg-white/[0.06]",
      destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      link: "underline text-primary hover:text-primary/80 p-0 h-auto",
    };

    const sizeClasses = {
      default: "h-9 px-4 py-2 text-sm",
      sm: "h-8 px-3 text-xs",
      lg: "h-10 px-5 text-sm",
      icon: "h-8 w-8 p-0",
    };

    return (
      <button
        type={type}
        className={cn(
          "inline-flex cursor-pointer items-center justify-center rounded-lg font-medium tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40 disabled:pointer-events-none",
          variantClasses[variant],
          variant !== "link" ? sizeClasses[size] : undefined,
          className,
        )}
        {...props}
        ref={ref}
      >
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
