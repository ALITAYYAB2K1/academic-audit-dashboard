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

  // Fetch accessible departments for Department Switcher (Admin / Auditor)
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
      return "Auditor Mode · Can score criteria & log findings";
    }
    if (user.role === UserRole.DEPT_FOCAL_PERSON) {
      return "Focal Person Mode · Can self-assess & upload versioned evidence";
    }
    return "Directorate Oversight · Full read & governance access";
  })();

  return (
    <AppShell>
      {/* Integrated Header */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <Link
              href="/audit"
              className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#4F5B6B] hover:text-[#0D213D]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Scoped Departments
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              {checklist?.department.campus && (
                <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-2 py-0.5 font-mono text-[11px] font-medium text-[#F4F0E6]">
                  {checklist.department.campus.code}
                </span>
              )}
              {checklist && (
                <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[12px] font-semibold text-[#0D213D]">
                  {checklist.department.code}
                </span>
              )}
              <h1 className="font-serif text-[23px] font-semibold leading-tight text-[#182230]">
                {checklist?.department.name ?? "Department Audit Checklist"}
              </h1>
              {checklist && (
                <CycleStatusBadge status={checklist.cycle.status} />
              )}
            </div>
            {checklist && checklist.department.programs.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.05em] text-[#4F5B6B]">
                  <GraduationCap className="h-3.5 w-3.5 text-[#0D213D]" />
                  Programs:
                </span>
                {checklist.department.programs.map((prog) => (
                  <span
                    key={prog.id}
                    title={prog.name}
                    className="inline-flex items-center gap-1 rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#284436]"
                  >
                    {prog.code}
                    {prog.accreditationBody && (
                      <span className="text-[9.5px] font-normal text-[#3E6250]">
                        · {prog.accreditationBody}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[#4F5B6B]">
              <span>
                {checklist
                  ? `${checklist.cycle.title} (${checklist.cycle.academicTerm})`
                  : "Loading cycle details..."}
              </span>
              {permissionNote && (
                <>
                  <span className="text-[#CFC6B4]">|</span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0D213D]">
                    <Shield className="h-3 w-3 text-[#B8860B]" />
                    {permissionNote}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right Controls: Download Dossier ZIP + Department Switcher */}
          <div className="flex flex-wrap items-center gap-2.5">
            {checklist && (
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadDossier()}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-1.5 text-[12px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
              >
                <FolderArchive className="h-3.5 w-3.5 text-[#D4A017]" />
                {downloadingZip
                  ? "Packaging ZIP..."
                  : "Download Audit Dossier (.ZIP)"}
              </button>
            )}

            {canSwitchDepartments &&
              (cycleSummary?.departmentCompliance?.length ?? 0) > 1 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="dept-switcher"
                    className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
                  >
                    Department
                  </label>
                  <select
                    id="dept-switcher"
                    value={departmentId}
                    onChange={(e) =>
                      router.push(`/audit/${cycleId}/${e.target.value}`)
                    }
                    className="min-w-[200px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12.5px] font-medium text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
          <div className="flex items-start gap-2.5 rounded-md border border-[#A63232]/45 bg-[#F0DADA] px-4 py-3.5 text-[13px] text-[#8B2626]">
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
            <div className="h-32 rounded-md border border-[#163156] bg-[#0D213D]/90" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-40 rounded-md border border-[#CFC6B4] parchment-skeleton"
              />
            ))}
          </div>
        ) : (
          <>
            {/* Dark Ink Navy Live Compliance & Readiness Gap Ribbon */}
            <section className="navy-blueprint-grid rounded-md border border-[#163156] bg-[#0D213D] p-5 text-[#F4F0E6]">
              <div className="grid grid-cols-1 items-center gap-5 xl:grid-cols-[270px_1fr_auto]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#D4A017]">
                      Auditor Weighted
                    </div>
                    <div className="mt-1 font-serif text-[36px] font-semibold leading-none tracking-[-0.02em] text-[#F4F0E6] tabular-nums">
                      {formatPercent(
                        checklist.auditorCompliance?.weightedCompliancePercent ??
                          checklist.compliance.compliancePercent
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[10.5px] text-[#F4F0E6]/65 tabular-nums">
                      Unw: {formatPercent(checklist.compliance.compliancePercent)}
                    </div>
                  </div>

                  <div className="border-l border-[#F4F0E6]/15 pl-3">
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#EFE5C8]/80">
                      Self-Assessed
                    </div>
                    <div className="mt-1 font-serif text-[30px] font-semibold leading-none text-[#EFE5C8] tabular-nums">
                      {formatPercent(
                        checklist.selfCompliance?.weightedCompliancePercent ?? 0
                      )}
                    </div>
                    <div
                      className={cn(
                        "mt-1 font-mono text-[10.5px] font-semibold tabular-nums",
                        (checklist.readinessGap ?? 0) < 0
                          ? "text-[#F3E6CC]"
                          : "text-[#DCE8E0]"
                      )}
                    >
                      Gap: {(checklist.readinessGap ?? 0) >= 0 ? "+" : ""}
                      {(checklist.readinessGap ?? 0).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Segmented Compliance Bar + Counts */}
                <div className="space-y-2.5">
                  <div className="flex h-3 w-full overflow-hidden rounded border border-[#F4F0E6]/15 bg-[#163156]">
                    {totalRated > 0 && (
                      <>
                        <div
                          style={{ width: `${compPct}%` }}
                          className="h-full bg-[#3E6250] transition-all duration-200"
                          title={`Compliant: ${checklist.compliance.compliantCount}`}
                        />
                        <div
                          style={{ width: `${partPct}%` }}
                          className="h-full bg-[#B8860B] transition-all duration-200"
                          title={`Partially Compliant: ${checklist.compliance.partiallyCompliantCount}`}
                        />
                        <div
                          style={{ width: `${nonCompPct}%` }}
                          className="h-full bg-[#A63232] transition-all duration-200"
                          title={`Non-Compliant: ${checklist.compliance.nonCompliantCount}`}
                        />
                        <div
                          style={{ width: `${naPct}%` }}
                          className="h-full bg-[#64707D] transition-all duration-200"
                          title={`Not Applicable: ${checklist.compliance.naCount}`}
                        />
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11.5px] tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-[#DCE8E0]">
                      <span className="h-2 w-2 rounded-full bg-[#3E6250]" />
                      Compliant: {checklist.compliance.compliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#EFE5C8]">
                      <span className="h-2 w-2 rounded-full bg-[#B8860B]" />
                      Partial: {checklist.compliance.partiallyCompliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#F0DADA]">
                      <span className="h-2 w-2 rounded-full bg-[#A63232]" />
                      Non-Comp: {checklist.compliance.nonCompliantCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#F4F0E6]/65">
                      <span className="h-2 w-2 rounded-full bg-[#64707D]" />
                      N.A.: {checklist.compliance.naCount}
                    </span>
                  </div>
                </div>

                {/* Exact Monospace Formula Well */}
                <div className="rounded border border-[#B8860B]/40 bg-[#163156]/85 px-3.5 py-2.5 font-mono text-[11px] tabular-nums">
                  <div className="text-[9.5px] uppercase tracking-[0.08em] text-[#D4A017]">
                    HEC Scoring Formula
                  </div>
                  <div className="mt-1 text-[#EFE5C8]">
                    (C + 0.5×P) / Applicable × 100
                  </div>
                  <div className="mt-0.5 text-[#F4F0E6]/80">
                    ({checklist.compliance.compliantCount} + 0.5×
                    {checklist.compliance.partiallyCompliantCount}) /{" "}
                    {checklist.compliance.applicableCount} × 100 ={" "}
                    <span className="font-semibold text-[#F4F0E6]">
                      {formatPercent(checklist.compliance.compliancePercent)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Editorial Criterion Ledger */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Audit Criteria Ledger ({checklist.criteria.length})
                </span>
                {user && (
                  <span className="font-mono text-[11px] text-[#4F5B6B]">
                    Signed in as {getRoleLabel(user.role)}
                  </span>
                )}
              </div>

              {checklist.criteria.length === 0 ? (
                <div className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-6 py-12 text-center">
                  <p className="text-[14px] font-semibold text-[#182230]">
                    No criteria defined for this cycle yet
                  </p>
                  <p className="mt-1 text-[12px] text-[#4F5B6B]">
                    Add checklist criteria in Cycles &amp; Planning to begin the mock audit.
                  </p>
                </div>
              ) : (
                checklist.criteria.map((criterion) => (
                  <CriterionLedgerRow
                    key={`${criterion.id}-${criterion.auditorRating?.updatedAt ?? "u"}-${criterion.selfRating?.updatedAt ?? "s"}`}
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
        <div className="min-h-screen bg-[#E8E2D5] p-6 space-y-4">
          <div className="h-10 w-72 rounded parchment-skeleton" />
          <div className="h-32 rounded-md border border-[#163156] bg-[#0D213D]/90" />
          <div className="h-44 rounded-md border border-[#CFC6B4] parchment-skeleton" />
        </div>
      }
    >
      <DepartmentAuditChecklistContent />
    </Suspense>
  );
}
