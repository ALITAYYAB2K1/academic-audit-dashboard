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
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-[24px] font-semibold leading-tight tracking-[-0.015em] text-[#182230]">
                Checklist &amp; Evidence Workspace
              </h1>
              {summary?.cycle && (
                <CycleStatusBadge status={summary.cycle.status} />
              )}
            </div>
            <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
              Select a scoped department to inspect evidence uploads, score HEC criteria, or log findings.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="audit-cycle-select"
              className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
            >
              Cycle
            </label>
            <select
              id="audit-cycle-select"
              value={activeCycleId}
              disabled={cyclesLoading || cycles.length === 0}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="min-w-[220px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12.5px] font-medium text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                className="h-44 rounded-md border border-[#CFC6B4] parchment-skeleton"
              />
            ))}
          </div>
        ) : !activeCycleId || departments.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-6 py-14 text-center">
            <Building2 className="h-8 w-8 text-[#4F5B6B]/60" />
            <h2 className="mt-3 font-serif text-[18px] font-semibold text-[#182230]">
              No accessible departments in this cycle
            </h2>
            <p className="mt-1 max-w-md text-[12.5px] text-[#4F5B6B]">
              {user?.role === UserRole.AUDITOR
                ? "You have not been assigned to any department in the selected audit cycle yet."
                : "Configure auditor assignments in Cycles & Planning to start executing this audit."}
            </p>
            <Link
              href="/cycles"
              className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156]"
            >
              Go to Cycles &amp; Planning
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : isSingleFocal ? (
          /* Single Prominent Card for Department Focal Person */
          <div className="mx-auto max-w-2xl rounded-md border-[1.5px] border-[#0D213D] border-t-[3px] border-t-[#B8860B] bg-[#F4F0E6] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded border border-[#3E6250]/40 bg-[#DCE8E0] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#284436]">
                {departments[0].departmentCode} · {getRoleLabel(user.role)}
              </span>
              {departments[0].overdueCaps > 0 && (
                <OverdueBadge daysOverdue={undefined} />
              )}
            </div>

            <h2 className="mt-3 font-serif text-[22px] font-semibold text-[#182230]">
              {departments[0].departmentName}
            </h2>
            <p className="mt-1 text-[13px] text-[#4F5B6B]">
              Upload verifiable HEC evidence artifacts, review auditor remarks, and track criterion compliance for{" "}
              <span className="font-semibold text-[#182230]">
                {summary?.cycle?.title}
              </span>
              .
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3 rounded border border-[#CFC6B4] bg-[#E2DACB]/55 p-3.5 font-mono tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Compliance
                </div>
                <div className="mt-0.5 text-[18px] font-semibold text-[#0D213D]">
                  {formatPercent(departments[0].compliancePercent)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Rated Criteria
                </div>
                <div className="mt-0.5 text-[18px] font-semibold text-[#182230]">
                  {departments[0].ratedCriteria}/{departments[0].totalCriteria}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Open Findings
                </div>
                <div className="mt-0.5 text-[18px] font-semibold text-[#9A5B13]">
                  {departments[0].openObservations}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <Link
                href={`/audit/${activeCycleId}/${departments[0].departmentId}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#0D213D] px-4 py-2.5 text-[13.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156]"
              >
                <ClipboardCheck className="h-4 w-4 text-[#D4A017]" />
                Open Department Audit Checklist
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {departments.map((dept) => {
              const meetsTarget = dept.compliancePercent >= 80;
              return (
                <Link
                  key={dept.departmentId}
                  href={`/audit/${activeCycleId}/${dept.departmentId}`}
                  className="group flex flex-col justify-between rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-5 transition-colors duration-150 hover:border-[#0D213D] hover:bg-[#EFEAE0]/70"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11.5px] font-medium text-[#0D213D]">
                        {dept.departmentCode}
                      </span>
                      {dept.overdueCaps > 0 ? (
                        <OverdueBadge
                          daysOverdue={undefined}
                          className="text-[10px]"
                        />
                      ) : (
                        <span
                          className={cn(
                            "font-mono text-[11px] font-semibold tabular-nums",
                            meetsTarget ? "text-[#3E6250]" : "text-[#9A5B13]"
                          )}
                        >
                          {meetsTarget ? "HEC READY" : "BELOW 80%"}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2.5 font-serif text-[18px] font-semibold leading-snug text-[#182230] group-hover:text-[#0D213D]">
                      {dept.departmentName}
                    </h2>

                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="font-serif text-[28px] font-semibold leading-none text-[#0D213D] tabular-nums">
                        {formatPercent(dept.compliancePercent)}
                      </span>
                      <span className="font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
                        {dept.ratedCriteria}/{dept.totalCriteria} rated
                      </span>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded bg-[#E2DACB]">
                      <div
                        style={{
                          width: `${Math.max(0, Math.min(100, dept.compliancePercent))}%`,
                        }}
                        className={cn(
                          "h-full",
                          dept.compliancePercent >= 80
                            ? "bg-[#3E6250]"
                            : dept.compliancePercent >= 65
                            ? "bg-[#0D213D]"
                            : "bg-[#9A5B13]"
                        )}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#CFC6B4] pt-3 text-[12px]">
                    <span className="font-mono text-[11px] text-[#4F5B6B] tabular-nums">
                      {dept.openObservations} open findings
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0D213D] group-hover:text-[#B8860B]">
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
