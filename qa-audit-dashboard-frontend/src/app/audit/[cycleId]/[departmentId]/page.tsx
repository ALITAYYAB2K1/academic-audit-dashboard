"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  FolderArchive,
  GraduationCap,
  Shield,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiDownloadBlob, apiRequest } from "@/lib/api";
import { cn, formatPercent, getRoleLabel } from "@/lib/utils";
import {
  ChecklistResponse,
  CycleStatus,
  DashboardSummary,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { CycleStatusBadge } from "@/components/ui/status-badge";
import { CriterionLedgerRow } from "@/components/audit/criterion-ledger-row";

function DepartmentAuditChecklistContent() {
  const params = useParams<{ cycleId: string; departmentId: string }>();
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();

  const cycleId = params.cycleId;
  const departmentId = params.departmentId;
  const [downloadingZip, setDownloadingZip] = useState(false);

  async function handleDownloadDossier() {
    if (!checklist) return;
    setDownloadingZip(true);
    try {
      const campusSlug = checklist.department.campus?.code ?? "BU";
      const fileName = `${campusSlug}-${checklist.department.code}-${checklist.cycle.academicTerm}-dossier.zip`;
      await apiDownloadBlob(
        `/api/reports/cycle/${cycleId}/department/${departmentId}/dossier`,
        fileName
      );
      toast.success("Audit Dossier (.ZIP) downloaded.");
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to download Audit Dossier ZIP."
      );
    } finally {
      setDownloadingZip(false);
    }
  }

  const {
    data: checklist,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["checklist", cycleId, departmentId],
    queryFn: () =>
      apiRequest<ChecklistResponse>("/api/ratings/checklist", {
        params: { cycleId, departmentId },
      }),
    enabled: isAuthenticated && Boolean(cycleId) && Boolean(departmentId),
  });

  const canSwitchDepartments =
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.CAMPUS_ADMIN ||
    user?.role === UserRole.AUDITOR;

  const { data: cycleSummary } = useQuery({
    queryKey: ["dashboard-summary", cycleId],
    queryFn: () =>
      apiRequest<DashboardSummary>("/api/dashboard/summary", {
        params: { cycleId },
      }),
    enabled: isAuthenticated && canSwitchDepartments && Boolean(cycleId),
  });

  const compliance = checklist?.compliance;
  const totalRated = compliance?.totalRated ?? 0;
  const segDenom = Math.max(totalRated, 1);
  const compPct = ((compliance?.compliantCount ?? 0) / segDenom) * 100;
  const partPct = ((compliance?.partiallyCompliantCount ?? 0) / segDenom) * 100;
  const nonCompPct = ((compliance?.nonCompliantCount ?? 0) / segDenom) * 100;
  const naPct = ((compliance?.naCount ?? 0) / segDenom) * 100;

  const permissionNote = (() => {
    if (!user || !checklist) return "";
    if (checklist.cycle.status !== CycleStatus.ACTIVE) {
      return `Read-only (${checklist.cycle.status} cycle)`;
    }
    if (user.role === UserRole.AUDITOR) {
      return "Auditor Mode · Can score criteria, review evidence & log findings";
    }
    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      return "Focal Person Mode · Can self-assess & upload versioned evidence";
    }
    return "Directorate Oversight · Full read & governance access";
  })();

  return (
    <AppShell>
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <Link
              href="/audit"
              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Scoped Departments
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {checklist?.department.campus && (
                <span className="rounded-full bg-[var(--brand-navy)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#FAF6EE]">
                  {checklist.department.campus.code}
                </span>
              )}
              {checklist && (
                <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2.5 py-0.5 font-mono text-[11.5px] font-semibold text-[var(--ink-primary)]">
                  {checklist.department.code}
                </span>
              )}
              <h1 className="font-serif text-[25px] font-semibold leading-tight text-[var(--ink-primary)]">
                {checklist?.department.name ?? "Department Audit Checklist"}
              </h1>
              {checklist && (
                <CycleStatusBadge status={checklist.cycle.status} />
              )}
            </div>
            {checklist && checklist.department.programs.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-secondary)]">
                  <GraduationCap className="h-3.5 w-3.5 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
                  Programs:
                </span>
                {checklist.department.programs.map((prog) => (
                  <span
                    key={prog.id}
                    title={prog.name}
                    className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--status-ok)]"
                  >
                    {prog.code}
                    {prog.accreditationBody && (
                      <span className="opacity-75">
                        · {prog.accreditationBody}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
              <span>
                {checklist
                  ? `${checklist.cycle.title} (${checklist.cycle.academicTerm})`
                  : "Loading cycle details..."}
              </span>
              {permissionNote && (
                <>
                  <span className="text-[var(--border-glass-strong)]">|</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-primary)]">
                    <Shield className="h-3 w-3 text-[var(--brand-gold)]" />
                    {permissionNote}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {checklist && (
              <Button
                variant="primary"
                loading={downloadingZip}
                onClick={() => void handleDownloadDossier()}
              >
                <FolderArchive className="h-3.5 w-3.5 text-[#E2AE36]" />
                {downloadingZip
                  ? "Packaging ZIP..."
                  : "Download Audit Dossier (.ZIP)"}
              </Button>
            )}

            {canSwitchDepartments &&
              (cycleSummary?.departmentCompliance?.length ?? 0) > 1 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="dept-switcher"
                    className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]"
                  >
                    Department
                  </label>
                  <select
                    id="dept-switcher"
                    value={departmentId}
                    onChange={(e) =>
                      router.push(`/audit/${cycleId}/${e.target.value}`)
                    }
                    className="tactile-input min-w-[205px] px-3 py-1.5 text-[12.5px] font-medium"
                  >
                    {cycleSummary?.departmentCompliance.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        [{d.campusCode}/{d.departmentCode}] {d.departmentName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {isError ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--status-danger)_42%,transparent)] bg-[var(--status-danger-soft)] px-5 py-4 text-[13px] text-[var(--status-danger)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">
                Unable to load department audit checklist
              </div>
              <p className="mt-0.5 text-[12px]">
                {error instanceof Error
                  ? error.message
                  : "Verify you have permission to access this department."}
              </p>
            </div>
          </div>
        ) : isLoading || !checklist ? (
          <div className="space-y-4">
            <div className="navy-glass-hero h-32 rounded-2xl opacity-80" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-44 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
              />
            ))}
          </div>
        ) : (
          <>
            {/* Maritime Navy Glass Live Compliance & Readiness Gap Ribbon */}
            <GlassCard
              variant="navy"
              padded
              className="bg-blueprint-grid animate-glass-enter"
            >
              <div className="grid grid-cols-1 items-center gap-5 xl:grid-cols-[280px_1fr_auto]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#E2AE36]">
                      Auditor Weighted
                    </div>
                    <div className="mt-1 font-serif text-[38px] font-semibold leading-none tracking-[-0.02em] text-[#FAF6EE] tabular-nums">
                      {formatPercent(
                        checklist.auditorCompliance
                          ?.weightedCompliancePercent ??
                          checklist.compliance.compliancePercent
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[10.5px] text-[#D7E2F1]/75 tabular-nums">
                      Unw: {formatPercent(checklist.compliance.compliancePercent)}
                    </div>
                  </div>

                  <div className="border-l border-white/15 pl-3">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#F7DF9C]">
                      Self-Assessed
                    </div>
                    <div className="mt-1 font-serif text-[32px] font-semibold leading-none text-[#F7DF9C] tabular-nums">
                      {formatPercent(
                        checklist.selfCompliance?.weightedCompliancePercent ?? 0
                      )}
                    </div>
                    <div
                      className={cn(
                        "mt-1 font-mono text-[10.5px] font-semibold tabular-nums",
                        (checklist.readinessGap ?? 0) < 0
                          ? "text-[#F7DF9C]"
                          : "text-[#B8F0D6]"
                      )}
                    >
                      Gap: {(checklist.readinessGap ?? 0) >= 0 ? "+" : ""}
                      {(checklist.readinessGap ?? 0).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Segmented Compliance Bar + Counts */}
                <div className="space-y-2.5">
                  <div className="flex h-3 w-full overflow-hidden rounded-full border border-white/15 bg-black/25">
                    {totalRated > 0 && (
                      <>
                        <div
                          style={{ width: `${compPct}%` }}
                          className="h-full bg-[#46B58B] transition-all duration-200"
                          title={`Compliant: ${checklist.compliance.compliantCount}`}
                        />
                        <div
                          style={{ width: `${partPct}%` }}
                          className="h-full bg-[#E2AE36] transition-all duration-200"
                          title={`Partially Compliant: ${checklist.compliance.partiallyCompliantCount}`}
                        />
                        <div
                          style={{ width: `${nonCompPct}%` }}
                          className="h-full bg-[#E86363] transition-all duration-200"
                          title={`Non-Compliant: ${checklist.compliance.nonCompliantCount}`}
                        />
                        <div
                          style={{ width: `${naPct}%` }}
                          className="h-full bg-[#7A889C] transition-all duration-200"
                          title={`Not Applicable: ${checklist.compliance.naCount}`}
                        />
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11.5px] tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-[#B8F0D6]">
                      <span className="h-2 w-2 rounded-full bg-[#46B58B]" />
                      Compliant: {checklist.compliance.compliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#F7DF9C]">
                      <span className="h-2 w-2 rounded-full bg-[#E2AE36]" />
                      Partial: {checklist.compliance.partiallyCompliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#FFD3D3]">
                      <span className="h-2 w-2 rounded-full bg-[#E86363]" />
                      Non-Comp: {checklist.compliance.nonCompliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#D7E2F1]/75">
                      <span className="h-2 w-2 rounded-full bg-[#7A889C]" />
                      N.A.: {checklist.compliance.naCount}
                    </span>
                  </div>
                </div>

                {/* Exact Monospace Formula Well */}
                <div className="rounded-xl border border-[#E2AE36]/35 bg-white/[0.06] px-4 py-3 font-mono text-[11px] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] tabular-nums">
                  <div className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#E2AE36]">
                    HEC Scoring Formula
                  </div>
                  <div className="mt-1 text-[#F7DF9C]">
                    (C + 0.5×P) / Applicable × 100
                  </div>
                  <div className="mt-0.5 text-[#D7E2F1]/85">
                    ({checklist.compliance.compliantCount} + 0.5×
                    {checklist.compliance.partiallyCompliantCount}) /{" "}
                    {checklist.compliance.applicableCount} × 100 ={" "}
                    <span className="font-semibold text-[#FAF6EE]">
                      {formatPercent(checklist.compliance.compliancePercent)}
                    </span>
                  </div>
                </div>
              </div>
            </GlassCard>

            {/* Frosted Glass Criterion Ledger */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Audit Criteria Ledger ({checklist.criteria.length})
                </span>
                {user && (
                  <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                    Signed in as {getRoleLabel(user.role)}
                  </span>
                )}
              </div>

              {checklist.criteria.length === 0 ? (
                <GlassCard padded className="py-12 text-center">
                  <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                    No criteria defined for this cycle yet
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                    Add checklist criteria or clone an accreditation template in
                    Cycles &amp; Templates.
                  </p>
                </GlassCard>
              ) : (
                checklist.criteria.map((criterion) => (
                  <CriterionLedgerRow
                    key={`${criterion.id}-${
                      criterion.auditorRating?.updatedAt ?? "u"
                    }-${criterion.selfRating?.updatedAt ?? "s"}`}
                    cycleId={cycleId}
                    departmentId={departmentId}
                    cycleStatus={checklist.cycle.status}
                    criterion={criterion}
                    programs={checklist.department.programs}
                    userRole={user?.role ?? UserRole.DEPT_FOCAL_PERSON}
                    userDepartmentId={user?.departmentId ?? null}
                  />
                ))
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}

export default function DepartmentAuditChecklistPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen space-y-4 p-6">
          <div className="h-10 w-72 rounded-xl skeleton-parchment" />
          <div className="navy-glass-hero h-32 rounded-2xl opacity-80" />
          <div className="h-44 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
        </div>
      }
    >
      <DepartmentAuditChecklistContent />
    </Suspense>
  );
}
