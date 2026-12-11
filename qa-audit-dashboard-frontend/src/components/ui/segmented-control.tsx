"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "glass-recessed inline-flex items-center gap-1 p-1 rounded-xl",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 font-semibold rounded-lg transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer select-none whitespace-nowrap",
              size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs",
              active
                ? "bg-[var(--glass-elevated)] text-[var(--ink-primary)] shadow-[var(--shadow-thumb)] border border-[var(--border-glass)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent"
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  "font-mono text-[10px] tabular-nums px-1.5 py-0.5 rounded-full",
                  active
                    ? "bg-[var(--brand-gold-soft)] text-[var(--brand-gold)]"
                    : "bg-[var(--glass-hover)] text-[var(--ink-secondary)]"
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
