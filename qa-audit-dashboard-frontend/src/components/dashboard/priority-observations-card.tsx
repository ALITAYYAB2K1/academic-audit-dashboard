"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { cn, formatShortDate } from "@/lib/utils";
import {
  Observation,
  ObservationSeverity,
  ObservationStatus,
} from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  ObservationStatusBadge,
  OverdueBadge,
  SeverityBadge,
} from "@/components/ui/status-badge";

type QueueFilter = "ALL" | "OVERDUE" | "ESCALATED" | "MAJOR_NC";

interface PriorityObservationsCardProps {
  observations: Observation[];
  isLoading?: boolean;
}

function getDaysOverdue(targetDate?: string | null): number | undefined {
  if (!targetDate) return undefined;
  const target = new Date(targetDate).getTime();
  if (Number.isNaN(target)) return undefined;
  const diff = Date.now() - target;
  if (diff <= 0) return undefined;
  return Math.max(1, Math.floor(diff / (24 * 60 * 60 * 1000)));
}

export function PriorityObservationsCard({
  observations,
  isLoading,
}: PriorityObservationsCardProps) {
  const [filter, setFilter] = useState<QueueFilter>("ALL");

  const counts = useMemo(() => {
    const overdue = observations.filter((o) => o.isOverdue).length;
    const escalated = observations.filter((o) =>
      Boolean(o.cap?.escalatedAt)
    ).length;
    const major = observations.filter(
      (o) => o.severity === ObservationSeverity.MAJOR_NC
    ).length;
    return { all: observations.length, overdue, escalated, major };
  }, [observations]);

  const filtered = useMemo(() => {
    const list = observations.filter((obs) => {
      if (filter === "OVERDUE") return obs.isOverdue;
      if (filter === "ESCALATED") return Boolean(obs.cap?.escalatedAt);
      if (filter === "MAJOR_NC")
        return obs.severity === ObservationSeverity.MAJOR_NC;
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      const sevWeight = {
        [ObservationSeverity.MAJOR_NC]: 0,
        [ObservationSeverity.MINOR_NC]: 1,
        [ObservationSeverity.OFI]: 2,
      };
      if (sevWeight[a.severity] !== sevWeight[b.severity]) {
        return sevWeight[a.severity] - sevWeight[b.severity];
      }
      if (
        a.status === ObservationStatus.VERIFIED_CLOSED &&
        b.status !== ObservationStatus.VERIFIED_CLOSED
      ) {
        return 1;
      }
      if (
        b.status === ObservationStatus.VERIFIED_CLOSED &&
        a.status !== ObservationStatus.VERIFIED_CLOSED
      ) {
        return -1;
      }
      return 0;
    });
  }, [observations, filter]);

  return (
    <GlassCard className="overflow-hidden animate-glass-enter">
      {/* Header & Segmented Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-4">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[var(--ink-primary)]">
            Priority Observations &amp; Overdue CAP Queue
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
            Non-conformities prioritized by CAP deadline breach and severity.
          </p>
        </div>

        <SegmentedControl<QueueFilter>
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "ALL", label: "All", count: counts.all },
            { value: "OVERDUE", label: "Overdue", count: counts.overdue },
            { value: "ESCALATED", label: "Escalated", count: counts.escalated },
            { value: "MAJOR_NC", label: "Major NC", count: counts.major },
          ]}
        />
      </div>

      {/* Table Body */}
      {isLoading ? (
        <div className="space-y-2.5 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-12 rounded-xl border border-[var(--border-glass)] skeleton-parchment"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <CheckCircle2 className="h-7 w-7 text-[var(--status-ok)]" />
          <p className="mt-2 text-[13.5px] font-semibold text-[var(--ink-primary)]">
            {filter === "OVERDUE"
              ? "No overdue CAPs in this cycle"
              : filter === "ESCALATED"
              ? "No auto-escalated CAPs"
              : filter === "MAJOR_NC"
              ? "No Major Non-Conformities recorded"
              : "No observations logged yet for this cycle"}
          </p>
          <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
            All findings matching this filter are currently clear.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)]/70 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                <th className="px-4 py-3">Dept / Code</th>
                <th className="px-4 py-3">Finding &amp; Severity</th>
                <th className="px-4 py-3">CAP Target</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)] text-[12.5px]">
              {filtered.slice(0, 8).map((obs) => {
                const daysOverdue = obs.isOverdue
                  ? getDaysOverdue(obs.cap?.targetDate)
                  : undefined;

                return (
                  <tr
                    key={obs.id}
                    className={cn(
                      "transition-colors duration-150 hover:bg-[var(--glass-hover)]",
                      obs.isOverdue && "bg-[var(--status-danger-soft)]/45"
                    )}
                  >
                    <td
                      className={cn(
                        "whitespace-nowrap px-4 py-3.5 align-top",
                        obs.isOverdue &&
                          "border-l-[3px] border-l-[var(--status-danger)]"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {obs.department.campus?.code && (
                          <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                            {obs.department.campus.code}
                          </span>
                        )}
                        <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                          {obs.department.code}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                          {obs.criterion.code}
                        </span>
                      </div>
                      {obs.program && (
                        <div className="mt-1.5">
                          <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-ok)]">
                            {obs.program.code}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <Link
                        href={`/observations/${obs.id}`}
                        className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-sky)] hover:underline"
                      >
                        {obs.title}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <SeverityBadge severity={obs.severity} />
                        {obs.isOverdue && (
                          <OverdueBadge daysOverdue={daysOverdue} />
                        )}
                        {obs.cap?.escalatedAt && (
                          <span className="rounded-full bg-[var(--status-danger)] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#FAF6EE]">
                            ESCALATED
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top font-mono text-[11.5px] tabular-nums">
                      {obs.cap ? (
                        <div>
                          <div
                            className={cn(
                              "font-semibold",
                              obs.isOverdue
                                ? "text-[var(--status-danger)]"
                                : "text-[var(--ink-primary)]"
                            )}
                          >
                            {formatShortDate(obs.cap.targetDate)}
                          </div>
                          <div className="mt-0.5 max-w-[135px] truncate font-sans text-[11px] text-[var(--ink-secondary)]">
                            {obs.cap.responsiblePerson}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--ink-muted)]">
                          Awaiting CAP
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <ObservationStatusBadge status={obs.status} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                      <Link
                        href={`/observations/${obs.id}`}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--brand-navy)] dark:text-[var(--brand-sky)] hover:text-[var(--brand-gold)]"
                      >
                        Inspect
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      {observations.length > 0 && (
        <div className="flex items-center justify-between border-t border-[var(--border-glass)] bg-[var(--glass-recessed)]/50 px-5 py-3 text-[12px]">
          <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
            Showing {Math.min(filtered.length, 8)} of {filtered.length} matching
            findings
          </span>
          <Link
            href="/observations"
            className="inline-flex items-center gap-1 font-semibold text-[var(--brand-navy)] dark:text-[var(--brand-sky)] hover:text-[var(--brand-gold)]"
          >
            View All Observations
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </GlassCard>
  );
}
