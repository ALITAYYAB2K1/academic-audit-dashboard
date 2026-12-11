"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { cn, formatPercent } from "@/lib/utils";
import { DashboardSummary, ObservationStatus } from "@/types/api";

interface ReadinessAnchorCardProps {
  summary: DashboardSummary | null | undefined;
  isLoading?: boolean;
}

export function ReadinessAnchorCard({
  summary,
  isLoading,
}: ReadinessAnchorCardProps) {
  if (isLoading) {
    return (
      <section className="rounded-md border border-[#163156] bg-[#0D213D] p-5 text-[#F4F0E6]">
        <div className="h-4 w-44 rounded bg-[#163156]" />
        <div className="mt-4 h-12 w-36 rounded bg-[#163156]" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="h-16 rounded bg-[#163156]" />
          <div className="h-16 rounded bg-[#163156]" />
          <div className="h-16 rounded bg-[#163156]" />
          <div className="h-16 rounded bg-[#163156]" />
        </div>
      </section>
    );
  }

  const kpis = summary?.kpis;
  const compliance =
    kpis?.weightedCompliancePercent ?? kpis?.overallCompliancePercent ?? 0;
  const selfCompliance = kpis?.selfAssessedCompliancePercent ?? 0;
  const readinessGap = kpis?.readinessGap ?? 0;
  const deltaFromTarget = compliance - 80;
  const meetsTarget = compliance >= 80;

  const totalObs = kpis?.totalObservations ?? 0;
  const closedCount =
    summary?.observationsByStatus[ObservationStatus.VERIFIED_CLOSED] ?? 0;
  const capSubmittedCount =
    summary?.observationsByStatus[ObservationStatus.CAP_SUBMITTED] ?? 0;
  const openCount = summary?.observationsByStatus[ObservationStatus.OPEN] ?? 0;
  const reopenedCount =
    summary?.observationsByStatus[ObservationStatus.REOPENED] ?? 0;

  const segTotal = Math.max(totalObs, 1);
  const closedPct = (closedCount / segTotal) * 100;
  const submittedPct = (capSubmittedCount / segTotal) * 100;
  const openPct = (openCount / segTotal) * 100;
  const reopenedPct = (reopenedCount / segTotal) * 100;

  return (
    <section className="navy-blueprint-grid rounded-md border border-[#163156] bg-[#0D213D] p-5 text-[#F4F0E6]">
      {/* Top Eyebrow */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-[#D4A017]">
          Overall Audit Readiness
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums",
            meetsTarget
              ? "border-[#3E6250] bg-[#3E6250]/35 text-[#DCE8E0]"
              : "border-[#B8860B]/60 bg-[#B8860B]/20 text-[#EFE5C8]"
          )}
        >
          {meetsTarget ? (
            <ShieldCheck className="h-3 w-3" />
          ) : (
            <AlertTriangle className="h-3 w-3" />
          )}
          {deltaFromTarget >= 0
            ? `+${deltaFromTarget.toFixed(1)}% vs HEC`
            : `${deltaFromTarget.toFixed(1)}% to HEC 80%`}
        </span>
      </div>

      {/* Hero Serif Compliance Numeral */}
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <div className="font-serif text-[44px] font-semibold leading-none tracking-[-0.02em] text-[#F4F0E6] tabular-nums">
          {formatPercent(compliance)}
        </div>
        <div className="text-right">
          <div className="font-mono text-[11px] text-[#EFE5C8] tabular-nums">
            HEC TARGET: 80.0%
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] text-[#F4F0E6]/70 tabular-nums">
            {selfCompliance > 0
              ? `Self ${selfCompliance.toFixed(1)}% · Gap ${readinessGap >= 0 ? "+" : ""}${readinessGap.toFixed(1)}%`
              : "Weighted criterion score"}
          </div>
        </div>
      </div>

      {/* Segmented Ratio Bar */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#F4F0E6]/65 tabular-nums">
          <span>FINDINGS RESOLUTION RATIO</span>
          <span>
            {closedCount}/{totalObs} CLOSED
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded border border-[#F4F0E6]/15 bg-[#163156]">
          {totalObs === 0 ? (
            <div className="h-full w-full bg-[#3E6250]/45" />
          ) : (
            <>
              <div
                style={{ width: `${closedPct}%` }}
                className="h-full bg-[#3E6250]"
                title={`Verified Closed: ${closedCount}`}
              />
              <div
                style={{ width: `${submittedPct}%` }}
                className="h-full bg-[#B8860B]"
                title={`CAP Submitted: ${capSubmittedCount}`}
              />
              <div
                style={{ width: `${openPct}%` }}
                className="h-full bg-[#9A5B13]"
                title={`Open: ${openCount}`}
              />
              <div
                style={{ width: `${reopenedPct}%` }}
                className="h-full bg-[#A63232]"
                title={`Reopened: ${reopenedCount}`}
              />
            </>
          )}
        </div>
      </div>

      {/* 2x2 Monospace KPI Grid */}
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded border border-[#F4F0E6]/12 bg-[#163156]/75 p-3">
          <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#F4F0E6]/60">
            Active Cycles
          </div>
          <div className="mt-1 font-mono text-[20px] font-medium text-[#F4F0E6] tabular-nums">
            {kpis?.activeCyclesCount ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#EFE5C8]/75">
            {summary?.cycle?.academicTerm ?? "No cycle"}
          </div>
        </div>

        <div className="rounded border border-[#F4F0E6]/12 bg-[#163156]/75 p-3">
          <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#F4F0E6]/60">
            Open Findings
          </div>
          <div className="mt-1 font-mono text-[20px] font-medium text-[#F4F0E6] tabular-nums">
            {kpis?.openObservations ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#DCE8E0]/80 tabular-nums">
            M:{kpis?.majorNcOpen ?? 0} · m:{kpis?.minorNcOpen ?? 0} · O:{kpis?.ofiOpen ?? 0}
          </div>
        </div>

        <div
          className={cn(
            "rounded border p-3",
            (kpis?.overdueCapsCount ?? 0) > 0
              ? "border-[#A63232] bg-[#A63232]/25"
              : "border-[#F4F0E6]/12 bg-[#163156]/75"
          )}
        >
          <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#F4F0E6]/70">
            Overdue CAPs
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-[20px] font-medium tabular-nums">
            <span>{kpis?.overdueCapsCount ?? 0}</span>
            {(kpis?.overdueCapsCount ?? 0) === 0 && (
              <CheckCircle2 className="h-4 w-4 text-[#DCE8E0]" />
            )}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#F0DADA]/85">
            {(kpis?.overdueCapsCount ?? 0) > 0
              ? "Past target date"
              : "All on schedule"}
          </div>
        </div>

        <div
          className={cn(
            "rounded border p-3",
            (kpis?.escalatedCapsCount ?? 0) > 0
              ? "border-[#A63232] bg-[#A63232]/30"
              : "border-[#F4F0E6]/12 bg-[#163156]/75"
          )}
        >
          <div className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#F4F0E6]/70">
            Auto-Escalated
          </div>
          <div className="mt-1 font-mono text-[20px] font-medium text-[#F4F0E6] tabular-nums">
            {kpis?.escalatedCapsCount ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#F0DADA]/85">
            {(kpis?.escalatedCapsCount ?? 0) > 0
              ? "Head Office Alert"
              : "Zero escalations"}
          </div>
        </div>
      </div>
    </section>
  );
}
