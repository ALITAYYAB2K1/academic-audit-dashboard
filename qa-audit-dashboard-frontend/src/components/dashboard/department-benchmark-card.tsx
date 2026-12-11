"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, FolderArchive } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiDownloadBlob } from "@/lib/api";
import { cn, formatPercent } from "@/lib/utils";
import type { DashboardDepartmentCompliance } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { OverdueBadge } from "@/components/ui/status-badge";

interface DepartmentBenchmarkCardProps {
  cycleId: string | null;
  departments: DashboardDepartmentCompliance[];
  isLoading?: boolean;
}

function getBarColor(pct: number): string {
  if (pct >= 80) return "bg-[var(--status-ok)]";
  if (pct >= 65) return "bg-[var(--brand-sky)]";
  return "bg-[var(--status-warn)]";
}

function getScoreTextColor(pct: number): string {
  if (pct >= 80) return "text-[var(--status-ok)]";
  if (pct >= 65) return "text-[var(--brand-navy)] dark:text-[var(--brand-sky)]";
  return "text-[var(--status-warn)]";
}

export function DepartmentBenchmarkCard({
  cycleId,
  departments,
  isLoading,
}: DepartmentBenchmarkCardProps) {
  const [downloadingDeptId, setDownloadingDeptId] = useState<string | null>(
    null
  );

  async function handleDownloadDossier(dept: DashboardDepartmentCompliance) {
    if (!cycleId) return;
    setDownloadingDeptId(dept.departmentId);
    try {
      await apiDownloadBlob(
        `/api/reports/cycle/${cycleId}/department/${dept.departmentId}/dossier`,
        `${dept.campusCode}-${dept.departmentCode}-dossier.zip`
      );
      toast.success(`Audit Dossier ZIP downloaded for ${dept.departmentCode}.`);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to download Audit Dossier ZIP."
      );
    } finally {
      setDownloadingDeptId(null);
    }
  }

  if (isLoading) {
    return (
      <GlassCard padded>
        <div className="h-5 w-72 rounded-lg skeleton-parchment" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-14 rounded-xl border border-[var(--border-glass)] skeleton-parchment"
            />
          ))}
        </div>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="overflow-hidden animate-glass-enter">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-4">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[var(--ink-primary)]">
            Department Compliance vs. 80% HEC Benchmark
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
            Horizontal bullet ledger with Self-Assessment vs. Auditor Readiness
            Gap &amp; 1-click ZIP Dossier export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--status-ok)]" />
            &ge;80% Target
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-sky)]" />
            65–79%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--status-warn)]" />
            &lt;65% Risk
          </span>
        </div>
      </div>

      {/* Body */}
      {departments.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <Building2 className="h-7 w-7 text-[var(--ink-muted)]" />
          <p className="mt-2.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
            No departments scoped to this audit cycle
          </p>
          <p className="mt-1 max-w-sm text-[12px] text-[var(--ink-secondary)]">
            Assign auditors to departments in Cycles &amp; Templates to begin
            criterion scoring.
          </p>
          <Link href="/cycles" className="mt-4">
            <Button variant="primary" size="sm">
              Open Cycles &amp; Templates
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-glass)]">
          {/* Scale Reference Header */}
          <div className="hidden grid-cols-[minmax(160px,1.25fr)_minmax(200px,2fr)_92px_148px] items-center gap-4 bg-[var(--glass-recessed)]/70 px-5 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)] md:grid">
            <span>Department</span>
            <div className="relative flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span>0%</span>
              <span>40%</span>
              <span className="absolute left-[80%] -translate-x-1/2 whitespace-nowrap rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_40%,transparent)] bg-[var(--brand-gold-soft)] px-2 py-0.5 font-semibold text-[var(--brand-gold)]">
                HEC 80%
              </span>
              <span>100%</span>
            </div>
            <span className="text-right">Score</span>
            <span className="text-right">Actions</span>
          </div>

          {departments.map((dept) => {
            const weightedPct =
              dept.weightedCompliancePercent ?? dept.compliancePercent;
            const clampedPct = Math.max(0, Math.min(100, weightedPct));
            const checklistHref = cycleId
              ? `/audit/${cycleId}/${dept.departmentId}`
              : "/audit";
            const hasSelf = (dept.selfAssessedPercent ?? 0) > 0;

            return (
              <div
                key={dept.departmentId}
                className="grid grid-cols-1 items-center gap-3 px-5 py-4 transition-colors duration-150 hover:bg-[var(--glass-hover)] md:grid-cols-[minmax(160px,1.25fr)_minmax(200px,2fr)_92px_148px] md:gap-4"
              >
                {/* Department Info */}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {dept.campusCode && (
                      <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                        {dept.campusCode}
                      </span>
                    )}
                    <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                      {dept.departmentCode}
                    </span>
                    <span className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)]">
                      {dept.departmentName}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                    <span>
                      {dept.ratedCriteria}/{dept.totalCriteria} rated
                    </span>
                    {hasSelf && (
                      <span
                        className={cn(
                          "whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                          dept.readinessGap < 0
                            ? "border-[color-mix(in_srgb,var(--status-warn)_35%,transparent)] bg-[var(--status-warn-soft)] text-[var(--status-warn)]"
                            : "border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]"
                        )}
                      >
                        Self {dept.selfAssessedPercent.toFixed(0)}% · Audit{" "}
                        {weightedPct.toFixed(0)}% ({dept.readinessGap >= 0 ? "+" : ""}
                        {dept.readinessGap.toFixed(0)}%)
                      </span>
                    )}
                    {dept.overdueCaps > 0 && (
                      <OverdueBadge
                        daysOverdue={undefined}
                        className="py-0 text-[9.5px]"
                      />
                    )}
                  </div>
                </div>

                {/* Horizontal Bullet Bar with 80% Dashed Gold Target Line */}
                <div className="relative flex h-7 items-center">
                  <div className="relative h-3.5 w-full overflow-hidden rounded-full border border-[var(--border-glass)] bg-[var(--glass-recessed)] shadow-[var(--recessed-shadow)]">
                    <div
                      className="absolute inset-y-0 right-0 w-[20%] bg-[var(--status-ok-soft)]"
                      aria-hidden="true"
                    />
                    <div
                      style={{ width: `${clampedPct}%` }}
                      className={cn(
                        "relative z-10 h-full rounded-full transition-all duration-200",
                        getBarColor(weightedPct)
                      )}
                    />
                  </div>

                  <div
                    style={{ left: "80%" }}
                    className="pointer-events-none absolute inset-y-0 z-20 w-0 border-l-[1.5px] border-dashed border-[var(--brand-gold)]"
                    title="80% HEC Compliance Benchmark"
                    aria-hidden="true"
                  />
                </div>

                {/* Tabular Weighted + Unweighted Score */}
                <div className="flex items-center justify-between md:block md:text-right">
                  <span className="text-[11px] font-medium text-[var(--ink-secondary)] md:hidden">
                    Weighted Score
                  </span>
                  <div
                    className={cn(
                      "font-mono text-[14.5px] font-semibold tabular-nums",
                      getScoreTextColor(weightedPct)
                    )}
                  >
                    {formatPercent(weightedPct)}
                  </div>
                  <div className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                    Unw: {dept.compliancePercent.toFixed(1)}%
                  </div>
                </div>

                {/* Action Links */}
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <Link href={checklistHref}>
                    <Button variant="secondary" size="xs">
                      Checklist
                      <ArrowRight className="h-3 w-3" />
                    </Button>
                  </Link>
                  {cycleId && (
                    <Button
                      variant="gold"
                      size="xs"
                      loading={downloadingDeptId === dept.departmentId}
                      onClick={() => void handleDownloadDossier(dept)}
                      title="Download Audit Dossier (.ZIP)"
                    >
                      <FolderArchive className="h-3 w-3" />
                      ZIP
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
