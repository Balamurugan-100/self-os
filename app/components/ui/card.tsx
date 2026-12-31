import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = React.memo(function Card(
  props: React.HTMLAttributes<HTMLElement>
) {
  return (
    <div
      className={cn(
        "rounded-lg border border-gray-200 bg-white shadow-sm",
        props.className,
      )}
    >
      {props.children}
    </div>
  );
});

Card.displayName = "Card";

export const CardHeader = React.memo(function CardHeader(
  props: React.HTMLAttributes<HTMLElement>
) {
  return (
    <div
      className={cn("p-3", props.className)}
    >
      {props.children}
    </div>
  );
});

CardHeader.displayName = "CardHeader";

export const CardContent = React.memo(function CardContent(
  props: React.HTMLAttributes<HTMLElement>
) {
  return (
    <div
      className={cn("p-3", props.className)}
    >
      {props.children}
    </div>
  );
});

CardContent.displayName = "CardContent";

export const CardTitle = React.memo(function CardTitle(
  props: React.HTMLAttributes<HTMLElement>
) {
  return (
    <div
      className={cn("font-medium", props.className)}
    >
      {props.children}
    </div>
  );
});

CardTitle.displayName = "CardTitle";