"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, FolderArchive } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiDownloadBlob } from "@/lib/api";
import { cn, formatPercent } from "@/lib/utils";
import type { DashboardDepartmentCompliance } from "@/types/api";
import { OverdueBadge } from "@/components/ui/status-badge";

interface DepartmentBenchmarkCardProps {
  cycleId: string | null;
  departments: DashboardDepartmentCompliance[];
  isLoading?: boolean;
}

function getBarColor(pct: number): string {
  if (pct >= 80) return "bg-[#3E6250]";
  if (pct >= 65) return "bg-[#0D213D]";
  return "bg-[#9A5B13]";
}

function getScoreTextColor(pct: number): string {
  if (pct >= 80) return "text-[#284436]";
  if (pct >= 65) return "text-[#0D213D]";
  return "text-[#9A5B13]";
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
      <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-5">
        <div className="h-5 w-72 rounded parchment-skeleton" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-14 rounded border border-[#CFC6B4] parchment-skeleton"
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3.5">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[#182230]">
            Department Compliance vs. 80% HEC Benchmark
          </h2>
          <p className="mt-0.5 text-[12px] text-[#4F5B6B]">
            Horizontal bullet ledger with live criterion completion &amp; overdue CAP alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-[#4F5B6B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#3E6250]" />
            &ge;80% Target
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0D213D]" />
            65–79%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#9A5B13]" />
            &lt;65% Risk
          </span>
        </div>
      </div>

      {/* Body */}
      {departments.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <Building2 className="h-7 w-7 text-[#4F5B6B]/60" />
          <p className="mt-2.5 text-[13.5px] font-semibold text-[#182230]">
            No departments scoped to this audit cycle
          </p>
          <p className="mt-1 max-w-sm text-[12px] text-[#4F5B6B]">
            Assign auditors to departments in Cycles &amp; Planning to begin criterion scoring.
          </p>
          <Link
            href="/cycles"
            className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156]"
          >
            Open Cycles &amp; Planning
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[#CFC6B4]">
          {/* Scale Reference Header */}
          <div className="hidden grid-cols-[minmax(160px,1.25fr)_minmax(200px,2fr)_84px_126px] items-center gap-4 bg-[#E2DACB]/80 px-5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B] md:grid">
            <span>Department</span>
            <div className="relative flex items-center justify-between font-mono text-[10px] tabular-nums">
              <span>0%</span>
              <span>40%</span>
              <span
                className="absolute left-[80%] -translate-x-1/2 rounded bg-[#EFE5C8] px-1.5 py-0.5 font-semibold text-[#7A5907] border border-[#B8860B]/40"
              >
                HEC 80%
              </span>
              <span>100%</span>
            </div>
            <span className="text-right">Score</span>
            <span className="text-right">Action</span>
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
                className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-[#EFEAE0]/70 md:grid-cols-[minmax(160px,1.25fr)_minmax(200px,2fr)_92px_142px] md:gap-4"
              >
                {/* Department Info */}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {dept.campusCode && (
                      <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#F4F0E6]">
                        {dept.campusCode}
                      </span>
                    )}
                    <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#0D213D]">
                      {dept.departmentCode}
                    </span>
                    <span className="truncate text-[13.5px] font-semibold text-[#182230]">
                      {dept.departmentName}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                    <span>
                      {dept.ratedCriteria}/{dept.totalCriteria} rated
                    </span>
                    {hasSelf && (
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0 font-mono text-[10px] font-semibold",
                          dept.readinessGap < 0
                            ? "border-[#9A5B13]/35 bg-[#F3E6CC] text-[#7D490E]"
                            : "border-[#3E6250]/35 bg-[#DCE8E0] text-[#284436]"
                        )}
                      >
                        Self {dept.selfAssessedPercent.toFixed(0)}% vs Audit{" "}
                        {weightedPct.toFixed(0)}% ·{" "}
                        {dept.readinessGap >= 0 ? "+" : ""}
                        {dept.readinessGap.toFixed(0)}% Gap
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

                {/* Horizontal Bullet Bar with 80% Dashed Brass Target Line */}
                <div className="relative flex h-7 items-center">
                  <div className="relative h-3.5 w-full overflow-hidden rounded border border-[#CFC6B4] bg-[#E2DACB]">
                    <div
                      className="absolute inset-y-0 right-0 w-[20%] bg-[#DCE8E0]/45"
                      aria-hidden="true"
                    />
                    <div
                      style={{ width: `${clampedPct}%` }}
                      className={cn(
                        "relative z-10 h-full transition-all duration-200",
                        getBarColor(weightedPct)
                      )}
                    />
                  </div>

                  <div
                    style={{ left: "80%" }}
                    className="pointer-events-none absolute inset-y-0 z-20 w-0 border-l-[1.5px] border-dashed border-[#B8860B]"
                    title="80% HEC Compliance Benchmark"
                    aria-hidden="true"
                  />
                </div>

                {/* Tabular Weighted + Unweighted Score */}
                <div className="flex items-center justify-between md:block md:text-right">
                  <span className="text-[11px] font-medium text-[#4F5B6B] md:hidden">
                    Weighted Score
                  </span>
                  <div
                    className={cn(
                      "font-mono text-[14px] font-semibold tabular-nums",
                      getScoreTextColor(weightedPct)
                    )}
                  >
                    {formatPercent(weightedPct)}
                  </div>
                  <div className="font-mono text-[10px] text-[#4F5B6B] tabular-nums">
                    Unw: {dept.compliancePercent.toFixed(1)}%
                  </div>
                </div>

                {/* Action Links: Open Checklist + ZIP Dossier */}
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <Link
                    href={checklistHref}
                    className="inline-flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2 py-1 text-[11px] font-semibold text-[#0D213D] transition-colors hover:border-[#0D213D] hover:bg-[#0D213D] hover:text-[#F4F0E6]"
                  >
                    Checklist
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                  {cycleId && (
                    <button
                      type="button"
                      disabled={downloadingDeptId === dept.departmentId}
                      onClick={() => void handleDownloadDossier(dept)}
                      title="Download Audit Dossier (.ZIP)"
                      className="inline-flex items-center gap-1 rounded border border-[#B8860B]/45 bg-[#EFE5C8]/75 px-2 py-1 text-[11px] font-semibold text-[#7A5907] transition-colors hover:bg-[#0D213D] hover:text-[#F4F0E6] disabled:opacity-50 cursor-pointer"
                    >
                      <FolderArchive className="h-3 w-3" />
                      {downloadingDeptId === dept.departmentId ? "..." : "ZIP"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
