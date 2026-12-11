"use client";

import React from "react";
import { cn } from "@/lib/utils";
import {
  CapStatus,
  CycleStatus,
  EvidenceReviewStatus,
  ObservationSeverity,
  ObservationStatus,
  RatingValue,
} from "@/types/api";

type BadgeVariant = "sage" | "ochre" | "crimson" | "brass" | "navy" | "neutral";

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  sage: "bg-[var(--status-ok-soft)] text-[var(--status-ok)] border-[color-mix(in_srgb,var(--status-ok)_28%,transparent)]",
  ochre:
    "bg-[var(--status-warn-soft)] text-[var(--status-warn)] border-[color-mix(in_srgb,var(--status-warn)_28%,transparent)]",
  crimson:
    "bg-[var(--status-danger-soft)] text-[var(--status-danger)] border-[color-mix(in_srgb,var(--status-danger)_32%,transparent)]",
  brass:
    "bg-[var(--brand-gold-soft)] text-[var(--brand-gold)] border-[color-mix(in_srgb,var(--brand-gold)_32%,transparent)]",
  navy: "bg-[var(--brand-sky-soft)] text-[var(--brand-navy)] dark:text-[var(--brand-sky)] border-[color-mix(in_srgb,var(--brand-sky)_30%,transparent)]",
  neutral:
    "bg-[var(--glass-recessed)] text-[var(--ink-secondary)] border-[var(--border-glass-strong)]",
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  sage: "bg-[var(--status-ok)]",
  ochre: "bg-[var(--status-warn)]",
  crimson: "bg-[var(--status-danger)]",
  brass: "bg-[var(--brand-gold)]",
  navy: "bg-[var(--brand-sky)]",
  neutral: "bg-[var(--ink-muted)]",
};

interface BaseBadgeProps {
  label: string;
  variant: BadgeVariant;
  showDot?: boolean;
  mono?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  variant,
  showDot = false,
  mono = false,
  className,
}: BaseBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.02em] whitespace-nowrap",
        mono && "font-mono tabular-nums",
        VARIANT_STYLES[variant],
        className
      )}
    >
      {showDot && (
        <span
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            DOT_STYLES[variant]
          )}
        />
      )}
      {label}
    </span>
  );
}

export function CycleStatusBadge({
  status,
  className,
}: {
  status: CycleStatus;
  className?: string;
}) {
  const map: Record<CycleStatus, { label: string; variant: BadgeVariant }> = {
    [CycleStatus.DRAFT]: { label: "Draft", variant: "neutral" },
    [CycleStatus.ACTIVE]: { label: "Active", variant: "sage" },
    [CycleStatus.COMPLETED]: { label: "Completed", variant: "navy" },
    [CycleStatus.ARCHIVED]: { label: "Archived", variant: "neutral" },
  };
  const cfg = map[status] ?? { label: status, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      showDot={status === CycleStatus.ACTIVE}
      className={className}
    />
  );
}

export function RatingBadge({
  rating,
  className,
}: {
  rating: RatingValue;
  className?: string;
}) {
  const map: Record<RatingValue, { label: string; variant: BadgeVariant }> = {
    [RatingValue.COMPLIANT]: { label: "Compliant", variant: "sage" },
    [RatingValue.PARTIALLY_COMPLIANT]: { label: "Partial", variant: "ochre" },
    [RatingValue.NON_COMPLIANT]: { label: "Non-Compliant", variant: "crimson" },
    [RatingValue.NA]: { label: "N/A", variant: "neutral" },
  };
  const cfg = map[rating] ?? { label: rating, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      showDot
      className={className}
    />
  );
}

export function SeverityBadge({
  severity,
  className,
}: {
  severity: ObservationSeverity;
  className?: string;
}) {
  const map: Record<
    ObservationSeverity,
    { label: string; variant: BadgeVariant }
  > = {
    [ObservationSeverity.MAJOR_NC]: { label: "Major NC", variant: "crimson" },
    [ObservationSeverity.MINOR_NC]: { label: "Minor NC", variant: "ochre" },
    [ObservationSeverity.OFI]: { label: "OFI", variant: "brass" },
  };
  const cfg = map[severity] ?? { label: severity, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      className={className}
    />
  );
}

export function ObservationStatusBadge({
  status,
  className,
}: {
  status: ObservationStatus;
  className?: string;
}) {
  const map: Record<
    ObservationStatus,
    { label: string; variant: BadgeVariant }
  > = {
    [ObservationStatus.OPEN]: { label: "Open", variant: "ochre" },
    [ObservationStatus.CAP_SUBMITTED]: {
      label: "CAP Submitted",
      variant: "brass",
    },
    [ObservationStatus.VERIFIED_CLOSED]: {
      label: "Verified Closed",
      variant: "sage",
    },
    [ObservationStatus.REOPENED]: { label: "Reopened", variant: "crimson" },
  };
  const cfg = map[status] ?? { label: status, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      showDot
      className={className}
    />
  );
}

export function CapStatusBadge({
  status,
  className,
}: {
  status: CapStatus;
  className?: string;
}) {
  const map: Record<CapStatus, { label: string; variant: BadgeVariant }> = {
    [CapStatus.PENDING]: { label: "Pending", variant: "neutral" },
    [CapStatus.SUBMITTED]: { label: "Submitted", variant: "ochre" },
    [CapStatus.APPROVED]: { label: "Approved", variant: "sage" },
    [CapStatus.REJECTED]: { label: "Rejected", variant: "crimson" },
  };
  const cfg = map[status] ?? { label: status, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      className={className}
    />
  );
}

export function OverdueBadge({
  daysOverdue,
  className,
}: {
  daysOverdue?: number;
  className?: string;
}) {
  const label =
    daysOverdue !== undefined ? `${daysOverdue}d OVERDUE` : "OVERDUE";
  return (
    <StatusBadge
      label={label}
      variant="crimson"
      mono
      className={cn("font-semibold uppercase", className)}
    />
  );
}

export function EvidenceReviewBadge({
  status,
  className,
}: {
  status: EvidenceReviewStatus;
  className?: string;
}) {
  const map: Record<
    EvidenceReviewStatus,
    { label: string; variant: BadgeVariant }
  > = {
    [EvidenceReviewStatus.PENDING]: {
      label: "Pending Review",
      variant: "neutral",
    },
    [EvidenceReviewStatus.ACCEPTED]: { label: "Accepted", variant: "sage" },
    [EvidenceReviewStatus.NEEDS_REVISION]: {
      label: "Needs Revision",
      variant: "crimson",
    },
  };
  const cfg = map[status] ?? { label: status, variant: "neutral" };
  return (
    <StatusBadge
      label={cfg.label}
      variant={cfg.variant}
      showDot
      className={className}
    />
  );
}

export function WeightBadge({
  weight,
  className,
}: {
  weight: number;
  className?: string;
}) {
  if (weight >= 3) {
    return (
      <StatusBadge
        label="×3 Critical"
        variant="crimson"
        mono
        className={className}
      />
    );
  }
  if (weight === 2) {
    return (
      <StatusBadge
        label="×2 High"
        variant="brass"
        mono
        className={className}
      />
    );
  }
  return (
    <StatusBadge
      label="×1 Standard"
      variant="neutral"
      mono
      className={className}
    />
  );
}
