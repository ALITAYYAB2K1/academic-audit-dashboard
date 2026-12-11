import React from "react";
import { cn } from "@/lib/utils";

export type GlassCardVariant = "default" | "elevated" | "recessed" | "navy";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassCardVariant;
  padded?: boolean;
}

const VARIANT_CLASSES: Record<GlassCardVariant, string> = {
  default: "glass-surface rounded-2xl",
  elevated: "glass-elevated rounded-2xl",
  recessed: "glass-recessed rounded-xl",
  navy: "navy-glass-hero rounded-2xl",
};

export function GlassCard({
  variant = "default",
  padded = false,
  className,
  children,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        VARIANT_CLASSES[variant],
        padded && "p-5 sm:p-6",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
