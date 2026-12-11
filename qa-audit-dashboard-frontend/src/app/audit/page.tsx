"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, ClipboardCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiRequest } from "@/lib/api";
import { cn, formatPercent, getRoleLabel } from "@/lib/utils";
import { AuditCycle, DashboardSummary, UserRole } from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { CycleStatusBadge, OverdueBadge } from "@/components/ui/status-badge";

export default function AuditSelectorPage() {
  const { user, isAuthenticated } = useAuth();
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");

  const { data: cycles = [], isLoading: cyclesLoading } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["dashboard-summary", selectedCycleId || "default"],
    queryFn: () =>
      apiRequest<DashboardSummary>("/api/dashboard/summary", {
        params: selectedCycleId ? { cycleId: selectedCycleId } : undefined,
      }),
    enabled: isAuthenticated,
  });

  const activeCycleId = selectedCycleId || summary?.cycle?.id || "";
  const departments = summary?.departmentCompliance ?? [];
  const isSingleFocal =
    user?.role === UserRole.DEPT_FOCAL_PERSON && departments.length === 1;

  return (
    <AppShell>
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
                Checklist &amp; Evidence Workspace
              </h1>
              {summary?.cycle && (
                <CycleStatusBadge status={summary.cycle.status} />
              )}
            </div>
            <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
              Select a scoped department to inspect versioned evidence uploads,
              record Self-Assessment or Auditor ratings, and export ZIP
              dossiers.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="audit-cycle-select"
              className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]"
            >
              Cycle
            </label>
            <select
              id="audit-cycle-select"
              value={activeCycleId}
              disabled={cyclesLoading || cycles.length === 0}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="tactile-input min-w-[220px] px-3 py-1.5 text-[12.5px] font-medium"
            >
              {cycles.length === 0 ? (
                <option value="">No cycles found</option>
              ) : (
                cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.academicTerm} — {c.title}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </header>

      <main className="flex-1 px-5 py-6 lg:px-6">
        {summaryLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-44 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
              />
            ))}
          </div>
        ) : !activeCycleId || departments.length === 0 ? (
          <GlassCard padded className="py-14 text-center">
            <Building2 className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
            <h2 className="mt-3 font-serif text-[19px] font-semibold text-[var(--ink-primary)]">
              No accessible departments in this cycle
            </h2>
            <p className="mx-auto mt-1 max-w-md text-[12.5px] text-[var(--ink-secondary)]">
              {user?.role === UserRole.AUDITOR
                ? "You have not been assigned to any department in the selected audit cycle yet."
                : "Configure auditor assignments in Cycles & Templates to start executing this audit."}
            </p>
            <Link href="/cycles" className="mt-4 inline-block">
              <Button variant="primary">
                Go to Cycles &amp; Templates
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </GlassCard>
        ) : isSingleFocal ? (
          <GlassCard
            variant="elevated"
            padded
            className="mx-auto max-w-2xl animate-glass-enter"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_38%,transparent)] bg-[var(--status-ok-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--status-ok)]">
                {departments[0].departmentCode} · {getRoleLabel(user.role)}
              </span>
              {departments[0].overdueCaps > 0 && (
                <OverdueBadge daysOverdue={undefined} />
              )}
            </div>

            <h2 className="mt-3 font-serif text-[23px] font-semibold text-[var(--ink-primary)]">
              {departments[0].departmentName}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
              Upload verifiable HEC evidence artifacts, complete department
              self-assessment, and track criterion compliance for{" "}
              <span className="font-semibold text-[var(--ink-primary)]">
                {summary?.cycle?.title}
              </span>
              .
            </p>

            <div className="glass-recessed mt-5 grid grid-cols-3 gap-3 rounded-xl p-4 font-mono tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Weighted Score
                </div>
                <div className="mt-0.5 text-[19px] font-semibold text-[var(--brand-navy)] dark:text-[var(--brand-sky)]">
                  {formatPercent(
                    departments[0].weightedCompliancePercent ??
                      departments[0].compliancePercent
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Rated Criteria
                </div>
                <div className="mt-0.5 text-[19px] font-semibold text-[var(--ink-primary)]">
                  {departments[0].ratedCriteria}/{departments[0].totalCriteria}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Open Findings
                </div>
                <div className="mt-0.5 text-[19px] font-semibold text-[var(--status-warn)]">
                  {departments[0].openObservations}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <Link
                href={`/audit/${activeCycleId}/${departments[0].departmentId}`}
                className="block"
              >
                <Button variant="primary" size="lg" className="w-full">
                  <ClipboardCheck className="h-4 w-4 text-[#E2AE36]" />
                  Open Department Audit Checklist
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 animate-glass-enter">
            {departments.map((dept) => {
              const score =
                dept.weightedCompliancePercent ?? dept.compliancePercent;
              const meetsTarget = score >= 80;
              return (
                <Link
                  key={dept.departmentId}
                  href={`/audit/${activeCycleId}/${dept.departmentId}`}
                  className="glass-surface group flex flex-col justify-between rounded-2xl p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-sky)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {dept.campusCode && (
                          <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                            {dept.campusCode}
                          </span>
                        )}
                        <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                          {dept.departmentCode}
                        </span>
                      </div>
                      {dept.overdueCaps > 0 ? (
                        <OverdueBadge
                          daysOverdue={undefined}
                          className="text-[10px]"
                        />
                      ) : (
                        <span
                          className={cn(
                            "font-mono text-[10.5px] font-semibold tabular-nums",
                            meetsTarget
                              ? "text-[var(--status-ok)]"
                              : "text-[var(--status-warn)]"
                          )}
                        >
                          {meetsTarget ? "HEC READY" : "BELOW 80%"}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2.5 font-serif text-[18px] font-semibold leading-snug text-[var(--ink-primary)]">
                      {dept.departmentName}
                    </h2>

                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="font-serif text-[30px] font-semibold leading-none text-[var(--brand-navy)] dark:text-[var(--brand-sky)] tabular-nums">
                        {formatPercent(score)}
                      </span>
                      <span className="font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                        {dept.ratedCriteria}/{dept.totalCriteria} rated
                      </span>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--glass-recessed)]">
                      <div
                        style={{
                          width: `${Math.max(0, Math.min(100, score))}%`,
                        }}
                        className={cn(
                          "h-full rounded-full transition-all duration-200",
                          score >= 80
                            ? "bg-[var(--status-ok)]"
                            : score >= 65
                            ? "bg-[var(--brand-sky)]"
                            : "bg-[var(--status-warn)]"
                        )}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border-glass)] pt-3 text-[12px]">
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      {dept.openObservations} open findings
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-navy)] dark:text-[var(--brand-sky)] group-hover:text-[var(--brand-gold)]">
                      Open Checklist
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </AppShell>
  );
}
