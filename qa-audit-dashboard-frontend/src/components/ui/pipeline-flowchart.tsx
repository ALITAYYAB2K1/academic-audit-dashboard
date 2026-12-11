"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardSummary, ObservationStatus } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

interface PipelineFlowchartProps {
  summary: DashboardSummary | null | undefined;
  isLoading?: boolean;
}

interface PipelineNode {
  step: string;
  label: string;
  metric: string;
  sublabel: string;
  href: string;
  state: "default" | "active" | "complete" | "bottleneck";
  alertTag?: string;
}

function ConnectorArrow({
  isAlert,
  isComplete,
}: {
  isAlert?: boolean;
  isComplete?: boolean;
}) {
  const strokeColor = isAlert
    ? "var(--status-danger)"
    : isComplete
    ? "var(--status-ok)"
    : "var(--border-glass-strong)";

  return (
    <div
      className="flex shrink-0 items-center justify-center px-1"
      aria-hidden="true"
    >
      <svg
        width="26"
        height="16"
        viewBox="0 0 26 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M1 8H20"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M17.5 3.75L24 8L17.5 12.25"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function PipelineFlowchart({
  summary,
  isLoading,
}: PipelineFlowchartProps) {
  if (isLoading) {
    return (
      <GlassCard padded>
        <div className="mb-4 flex items-center justify-between">
          <div className="h-4 w-56 rounded-lg skeleton-parchment" />
          <div className="h-4 w-36 rounded-lg skeleton-parchment" />
        </div>
        <div className="grid grid-cols-7 gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-[96px] rounded-xl border border-[var(--border-glass)] skeleton-parchment"
            />
          ))}
        </div>
      </GlassCard>
    );
  }

  const depts = summary?.departmentCompliance ?? [];
  const totalRated = depts.reduce((acc, d) => acc + d.ratedCriteria, 0);
  const totalCriteriaSlots = depts.reduce((acc, d) => acc + d.totalCriteria, 0);
  const activeCycles = summary?.kpis.activeCyclesCount ?? 0;
  const totalObs = summary?.kpis.totalObservations ?? 0;
  const openCount = summary?.observationsByStatus[ObservationStatus.OPEN] ?? 0;
  const reopenedCount =
    summary?.observationsByStatus[ObservationStatus.REOPENED] ?? 0;
  const capActionCount = openCount + reopenedCount;
  const capSubmittedCount =
    summary?.observationsByStatus[ObservationStatus.CAP_SUBMITTED] ?? 0;
  const closedCount =
    summary?.observationsByStatus[ObservationStatus.VERIFIED_CLOSED] ?? 0;
  const overdueCount = summary?.kpis.overdueCapsCount ?? 0;

  const firstDept = depts[0];
  const auditHref =
    summary?.cycle && firstDept
      ? `/audit/${summary.cycle.id}/${firstDept.departmentId}`
      : "/audit";

  const nodes: PipelineNode[] = [
    {
      step: "01",
      label: "Planning",
      metric: `${activeCycles} Active`,
      sublabel: `${depts.length} Depts Scoped`,
      href: "/cycles",
      state: activeCycles > 0 ? "complete" : "default",
    },
    {
      step: "02",
      label: "Evidence",
      metric: `${totalCriteriaSlots} Slots`,
      sublabel: "Dept Uploads",
      href: auditHref,
      state: totalCriteriaSlots > 0 ? "complete" : "default",
    },
    {
      step: "03",
      label: "Rating",
      metric: `${totalRated}/${totalCriteriaSlots}`,
      sublabel: `${(summary?.kpis.weightedCompliancePercent ?? summary?.kpis.overallCompliancePercent ?? 0).toFixed(1)}% Weighted`,
      href: auditHref,
      state:
        totalCriteriaSlots > 0 && totalRated === totalCriteriaSlots
          ? "complete"
          : totalRated > 0
          ? "active"
          : "default",
    },
    {
      step: "04",
      label: "Findings",
      metric: `${totalObs} Logged`,
      sublabel: `${summary?.kpis.majorNcOpen ?? 0} Major Open`,
      href: "/observations",
      state: totalObs > 0 ? "active" : "default",
    },
    {
      step: "05",
      label: "CAP Action",
      metric: `${capActionCount} Pending`,
      sublabel:
        reopenedCount > 0 ? `${reopenedCount} Reopened` : "Focal Response",
      href:
        overdueCount > 0
          ? "/observations?overdueOnly=true"
          : "/observations?status=OPEN",
      state:
        overdueCount > 0
          ? "bottleneck"
          : capActionCount > 0
          ? "active"
          : "default",
      alertTag: overdueCount > 0 ? `${overdueCount} OVERDUE` : undefined,
    },
    {
      step: "06",
      label: "Verification",
      metric: `${capSubmittedCount} Queue`,
      sublabel: "Auditor Review",
      href: "/observations?status=CAP_SUBMITTED",
      state: capSubmittedCount > 0 ? "active" : "default",
    },
    {
      step: "07",
      label: "Closure",
      metric: `${closedCount} Closed`,
      sublabel:
        totalObs > 0
          ? `${Math.round((closedCount / totalObs) * 100)}% Resolved`
          : "HEC Ready",
      href: "/observations?status=VERIFIED_CLOSED",
      state: closedCount > 0 ? "complete" : "default",
    },
  ];

  return (
    <GlassCard
      aria-label="7-Stage Academic Mock Audit Lifecycle Pipeline"
      className="overflow-hidden animate-glass-enter"
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-secondary)]">
            7-Stage Audit Lifecycle Pipeline
          </span>
          <span className="text-[var(--border-glass-strong)]">·</span>
          <span className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
            {summary?.cycle
              ? `${summary.cycle.title} (${summary.cycle.academicTerm})`
              : "No active audit cycle selected"}
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-medium text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--status-ok)]" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--brand-gold)]" />
            In Progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--status-danger)]" />
            Bottleneck
          </span>
        </div>
      </div>

      {/* Horizontal Flowchart Canvas */}
      <div className="overflow-x-auto px-5 py-4">
        <div className="flex min-w-[940px] items-stretch">
          {nodes.map((node, index) => {
            const isBottleneck = node.state === "bottleneck";
            const isComplete = node.state === "complete";
            const isActive = node.state === "active";

            return (
              <React.Fragment key={node.step}>
                <Link
                  href={node.href}
                  className={cn(
                    "group flex min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-xl border transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5",
                    isBottleneck
                      ? "border-[color-mix(in_srgb,var(--status-danger)_55%,transparent)] bg-[var(--glass-elevated)] shadow-[var(--shadow-card)]"
                      : isActive
                      ? "border-[color-mix(in_srgb,var(--brand-gold)_45%,transparent)] bg-[var(--glass-elevated)] shadow-[var(--shadow-card)]"
                      : isComplete
                      ? "border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--glass-elevated)] shadow-[var(--shadow-card)]"
                      : "border-[var(--border-glass)] bg-[var(--glass-recessed)] hover:bg-[var(--glass-elevated)]"
                  )}
                >
                  {/* Top Micro-Header */}
                  <div
                    className={cn(
                      "flex items-center justify-between border-b px-3 py-1.5",
                      isBottleneck
                        ? "border-[color-mix(in_srgb,var(--status-danger)_28%,transparent)] bg-[var(--status-danger-soft)]"
                        : isActive
                        ? "border-[color-mix(in_srgb,var(--brand-gold)_25%,transparent)] bg-[var(--brand-gold-soft)]"
                        : isComplete
                        ? "border-[color-mix(in_srgb,var(--status-ok)_22%,transparent)] bg-[var(--status-ok-soft)]"
                        : "border-[var(--border-glass)] bg-[var(--glass-recessed)]"
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-[10.5px] font-semibold tabular-nums",
                        isBottleneck
                          ? "text-[var(--status-danger)]"
                          : isActive
                          ? "text-[var(--brand-gold)]"
                          : isComplete
                          ? "text-[var(--status-ok)]"
                          : "text-[var(--ink-secondary)]"
                      )}
                    >
                      {node.step}
                    </span>

                    {node.alertTag ? (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] font-semibold tracking-[0.03em] text-[var(--status-danger)] tabular-nums">
                        <AlertCircle className="h-2.5 w-2.5" />
                        {node.alertTag}
                      </span>
                    ) : isComplete ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive
                            ? "bg-[var(--brand-gold)]"
                            : "bg-[var(--border-glass-strong)]"
                        )}
                      />
                    )}
                  </div>

                  {/* Body */}
                  <div className="px-3 py-3">
                    <div className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      {node.label}
                    </div>
                    <div
                      className={cn(
                        "mt-1 font-mono text-[13.5px] font-semibold tabular-nums",
                        isBottleneck
                          ? "text-[var(--status-danger)]"
                          : "text-[var(--brand-navy)] dark:text-[var(--brand-sky)]"
                      )}
                    >
                      {node.metric}
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] text-[var(--ink-secondary)]">
                      {node.sublabel}
                    </div>
                  </div>
                </Link>

                {index < nodes.length - 1 && (
                  <ConnectorArrow
                    isAlert={nodes[index + 1]?.state === "bottleneck"}
                    isComplete={isComplete}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </GlassCard>
  );
}
