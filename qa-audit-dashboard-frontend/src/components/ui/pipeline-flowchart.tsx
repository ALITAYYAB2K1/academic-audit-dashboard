"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DashboardSummary, ObservationStatus } from "@/types/api";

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

function ConnectorArrow({ isAlert }: { isAlert?: boolean }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center px-1"
      aria-hidden="true"
    >
      <svg
        width="26"
        height="14"
        viewBox="0 0 26 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <line
          x1="0"
          y1="7"
          x2="20"
          y2="7"
          stroke={isAlert ? "#A63232" : "#B5AA95"}
          strokeWidth="1.5"
        />
        <path
          d="M18 3L24.5 7L18 11V3Z"
          fill={isAlert ? "#A63232" : "#B5AA95"}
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
      <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="h-4 w-56 rounded parchment-skeleton" />
          <div className="h-4 w-32 rounded parchment-skeleton" />
        </div>
        <div className="grid grid-cols-7 gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-[88px] rounded border border-[#CFC6B4] parchment-skeleton"
            />
          ))}
        </div>
      </section>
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
      sublabel: `${(summary?.kpis.overallCompliancePercent ?? 0).toFixed(1)}% Score`,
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
      sublabel: reopenedCount > 0 ? `${reopenedCount} Reopened` : "Focal Response",
      href: overdueCount > 0 ? "/observations?overdueOnly=true" : "/observations?status=OPEN",
      state: overdueCount > 0 ? "bottleneck" : capActionCount > 0 ? "active" : "default",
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
      state:
        totalObs > 0 && closedCount === totalObs
          ? "complete"
          : closedCount > 0
          ? "complete"
          : "default",
    },
  ];

  return (
    <section
      aria-label="7-Stage Academic Mock Audit Lifecycle Pipeline"
      className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]"
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
            Audit Lifecycle Pipeline
          </span>
          <span className="text-[#CFC6B4]">|</span>
          <span className="text-[12px] font-medium text-[#182230]">
            {summary?.cycle
              ? `${summary.cycle.title} (${summary.cycle.academicTerm})`
              : "No active audit cycle selected"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#4F5B6B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#3E6250]" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B8860B]" />
            In Progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#A63232]" />
            Bottleneck
          </span>
        </div>
      </div>

      {/* Horizontal Flowchart Canvas */}
      <div className="overflow-x-auto px-4 py-4">
        <div className="flex min-w-[920px] items-stretch">
          {nodes.map((node, index) => {
            const isBottleneck = node.state === "bottleneck";
            const isComplete = node.state === "complete";
            const isActive = node.state === "active";

            return (
              <React.Fragment key={node.step}>
                <Link
                  href={node.href}
                  className={cn(
                    "group flex min-w-0 flex-1 flex-col justify-between rounded transition-colors duration-150",
                    isBottleneck
                      ? "border-[1.5px] border-[#A63232] bg-[#F4F0E6] hover:bg-[#F0DADA]/40"
                      : isActive
                      ? "border border-[#B8860B]/70 bg-[#EFE5C8]/45 hover:border-[#B8860B] hover:bg-[#EFE5C8]/75"
                      : isComplete
                      ? "border border-[#3E6250]/45 bg-[#F4F0E6] hover:border-[#3E6250]"
                      : "border border-[#CFC6B4] bg-[#EFEAE0]/70 hover:border-[#B5AA95] hover:bg-[#F4F0E6]"
                  )}
                >
                  {/* Top Micro-Header */}
                  <div
                    className={cn(
                      "flex items-center justify-between border-b px-2.5 py-1.5",
                      isBottleneck
                        ? "border-[#A63232]/30 bg-[#F0DADA]"
                        : isActive
                        ? "border-[#B8860B]/25 bg-[#EFE5C8]/80"
                        : isComplete
                        ? "border-[#3E6250]/20 bg-[#DCE8E0]/60"
                        : "border-[#CFC6B4] bg-[#E2DACB]/50"
                    )}
                  >
                    <span
                      className={cn(
                        "font-mono text-[10.5px] font-medium tabular-nums",
                        isBottleneck
                          ? "text-[#8B2626]"
                          : isActive
                          ? "text-[#7A5907]"
                          : isComplete
                          ? "text-[#284436]"
                          : "text-[#4F5B6B]"
                      )}
                    >
                      {node.step}
                    </span>

                    {node.alertTag ? (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] font-semibold tracking-[0.03em] text-[#A63232] tabular-nums">
                        <AlertCircle className="h-2.5 w-2.5" />
                        {node.alertTag}
                      </span>
                    ) : isComplete ? (
                      <CheckCircle2 className="h-3 w-3 text-[#3E6250]" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive ? "bg-[#B8860B]" : "bg-[#B5AA95]"
                        )}
                      />
                    )}
                  </div>

                  {/* Body */}
                  <div className="px-2.5 py-2.5">
                    <div className="text-[12px] font-semibold text-[#182230] group-hover:text-[#0D213D]">
                      {node.label}
                    </div>
                    <div
                      className={cn(
                        "mt-1 font-mono text-[13px] font-medium tabular-nums",
                        isBottleneck ? "text-[#A63232]" : "text-[#0D213D]"
                      )}
                    >
                      {node.metric}
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] text-[#4F5B6B]">
                      {node.sublabel}
                    </div>
                  </div>
                </Link>

                {index < nodes.length - 1 && (
                  <ConnectorArrow
                    isAlert={nodes[index + 1]?.state === "bottleneck"}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </section>
  );
}
