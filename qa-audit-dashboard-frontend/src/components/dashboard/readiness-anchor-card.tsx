"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { cn, formatPercent } from "@/lib/utils";
import { DashboardSummary, ObservationStatus } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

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
      <GlassCard variant="navy" padded>
        <div className="h-4 w-44 rounded-lg bg-white/10" />
        <div className="mt-4 h-12 w-36 rounded-lg bg-white/10" />
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="h-16 rounded-xl bg-white/10" />
          <div className="h-16 rounded-xl bg-white/10" />
          <div className="h-16 rounded-xl bg-white/10" />
          <div className="h-16 rounded-xl bg-white/10" />
        </div>
      </GlassCard>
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
    <GlassCard
      variant="navy"
      padded
      className="bg-blueprint-grid animate-glass-enter"
    >
      {/* Top Eyebrow */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#E2AE36]">
          Overall Audit Readiness
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
            meetsTarget
              ? "border-[#46B58B]/50 bg-[#46B58B]/20 text-[#B8F0D6]"
              : "border-[#E2AE36]/50 bg-[#E2AE36]/18 text-[#F7DF9C]"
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
      <div className="mt-4 flex items-baseline justify-between gap-3">
        <div className="font-serif text-[46px] font-semibold leading-none tracking-[-0.02em] text-[#FAF6EE] tabular-nums">
          {formatPercent(compliance)}
        </div>
        <div className="text-right">
          <div className="font-mono text-[11px] font-semibold text-[#F7DF9C] tabular-nums">
            HEC TARGET: 80.0%
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] text-[#D7E2F1]/80 tabular-nums">
            {selfCompliance > 0
              ? `Self ${selfCompliance.toFixed(1)}% · Gap ${
                  readinessGap >= 0 ? "+" : ""
                }${readinessGap.toFixed(1)}%`
              : "Weighted criterion score"}
          </div>
        </div>
      </div>

      {/* Segmented Ratio Bar */}
      <div className="mt-5">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-[#D7E2F1]/70 tabular-nums">
          <span>FINDINGS RESOLUTION RATIO</span>
          <span>
            {closedCount}/{totalObs} CLOSED
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full border border-white/15 bg-black/25">
          {totalObs === 0 ? (
            <div className="h-full w-full bg-[#46B58B]/45" />
          ) : (
            <>
              <div
                style={{ width: `${closedPct}%` }}
                className="h-full bg-[#46B58B]"
                title={`Verified Closed: ${closedCount}`}
              />
              <div
                style={{ width: `${submittedPct}%` }}
                className="h-full bg-[#E2AE36]"
                title={`CAP Submitted: ${capSubmittedCount}`}
              />
              <div
                style={{ width: `${openPct}%` }}
                className="h-full bg-[#D4832A]"
                title={`Open: ${openCount}`}
              />
              <div
                style={{ width: `${reopenedPct}%` }}
                className="h-full bg-[#E86363]"
                title={`Reopened: ${reopenedCount}`}
              />
            </>
          )}
        </div>
      </div>

      {/* 2x2 Monospace KPI Grid */}
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/12 bg-white/[0.06] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7E2F1]/65">
            Active Cycles
          </div>
          <div className="mt-1 font-mono text-[21px] font-semibold text-[#FAF6EE] tabular-nums">
            {kpis?.activeCyclesCount ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#F7DF9C]/80">
            {summary?.cycle?.academicTerm ?? "No cycle"}
          </div>
        </div>

        <div className="rounded-xl border border-white/12 bg-white/[0.06] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7E2F1]/65">
            Open Findings
          </div>
          <div className="mt-1 font-mono text-[21px] font-semibold text-[#FAF6EE] tabular-nums">
            {kpis?.openObservations ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#B8F0D6]/85 tabular-nums">
            M:{kpis?.majorNcOpen ?? 0} · m:{kpis?.minorNcOpen ?? 0} · O:
            {kpis?.ofiOpen ?? 0}
          </div>
        </div>

        <div
          className={cn(
            "rounded-xl border p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
            (kpis?.overdueCapsCount ?? 0) > 0
              ? "border-[#E86363]/65 bg-[#C73636]/25"
              : "border-white/12 bg-white/[0.06]"
          )}
        >
          <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7E2F1]/75">
            Overdue CAPs
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-[21px] font-semibold text-[#FAF6EE] tabular-nums">
            <span>{kpis?.overdueCapsCount ?? 0}</span>
            {(kpis?.overdueCapsCount ?? 0) === 0 && (
              <CheckCircle2 className="h-4 w-4 text-[#46B58B]" />
            )}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#FFD3D3]/85">
            {(kpis?.overdueCapsCount ?? 0) > 0
              ? "Past target date"
              : "All on schedule"}
          </div>
        </div>

        <div
          className={cn(
            "rounded-xl border p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
            (kpis?.escalatedCapsCount ?? 0) > 0
              ? "border-[#E86363]/70 bg-[#C73636]/30"
              : "border-white/12 bg-white/[0.06]"
          )}
        >
          <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D7E2F1]/75">
            Auto-Escalated
          </div>
          <div className="mt-1 font-mono text-[21px] font-semibold text-[#FAF6EE] tabular-nums">
            {kpis?.escalatedCapsCount ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#FFD3D3]/85">
            {(kpis?.escalatedCapsCount ?? 0) > 0
              ? "Head Office Alert"
              : "Zero escalations"}
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
