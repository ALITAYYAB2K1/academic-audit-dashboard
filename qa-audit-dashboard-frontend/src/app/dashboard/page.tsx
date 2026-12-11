"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Building2,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { apiDownloadBlob, apiRequest, ApiError } from "@/lib/api";
import { cn, formatPercent, formatShortDate } from "@/lib/utils";
import {
  AuditCycle,
  Campus,
  DashboardSummary,
  PaginatedObservationsResponse,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { CycleStatusBadge, OverdueBadge } from "@/components/ui/status-badge";
import { PipelineFlowchart } from "@/components/ui/pipeline-flowchart";
import { DepartmentBenchmarkCard } from "@/components/dashboard/department-benchmark-card";
import { PriorityObservationsCard } from "@/components/dashboard/priority-observations-card";
import { ReadinessAnchorCard } from "@/components/dashboard/readiness-anchor-card";
import { ObservationsBreakdownCard } from "@/components/dashboard/observations-breakdown-card";
import { CycleTrendsCard } from "@/components/dashboard/cycle-trends-card";
import { RecentWorkflowCard } from "@/components/dashboard/recent-workflow-card";

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuth();
  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [selectedCampusId, setSelectedCampusId] = useState<string>("");
  const [exportingType, setExportingType] = useState<"csv" | "pdf" | null>(
    null
  );

  // 0. Fetch campuses for SUPER_ADMIN campus switcher
  const { data: campuses = [] } = useQuery({
    queryKey: ["campuses"],
    queryFn: () => apiRequest<Campus[]>("/api/campuses"),
    enabled: isAuthenticated && isSuperAdmin,
  });

  // 1. Fetch all cycles for the cycle selector dropdown
  const { data: cycles = [], isLoading: cyclesLoading } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

  // 2. Fetch role-scoped executive dashboard summary
  const {
    data: summary,
    isLoading: summaryLoading,
    isError: summaryError,
    error: summaryErrorObj,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: [
      "dashboard-summary",
      selectedCycleId || "default",
      selectedCampusId || "all",
    ],
    queryFn: () =>
      apiRequest<DashboardSummary>("/api/dashboard/summary", {
        params: {
          cycleId: selectedCycleId || undefined,
          campusId: isSuperAdmin && selectedCampusId ? selectedCampusId : undefined,
        },
      }),
    enabled: isAuthenticated,
  });

  const activeCycleId = selectedCycleId || summary?.cycle?.id || "";

  // 3. Fetch observations for the Priority Observations & Overdue CAP Queue
  const { data: observationsResp, isLoading: observationsLoading } = useQuery({
    queryKey: [
      "dashboard-observations",
      activeCycleId,
      selectedCampusId || "all",
    ],
    queryFn: () =>
      apiRequest<PaginatedObservationsResponse>("/api/observations", {
        params: {
          cycleId: activeCycleId,
          campusId: isSuperAdmin && selectedCampusId ? selectedCampusId : undefined,
          limit: 50,
          page: 1,
        },
      }),
    enabled: isAuthenticated && Boolean(activeCycleId),
  });

  const canExportReports = useMemo(
    () =>
      user?.role === UserRole.SUPER_ADMIN ||
      user?.role === UserRole.CAMPUS_ADMIN ||
      user?.role === UserRole.AUDITOR,
    [user?.role]
  );

  async function handleExport(type: "csv" | "pdf") {
    if (!activeCycleId) {
      toast.error("Select an audit cycle before exporting reports.");
      return;
    }

    setExportingType(type);
    const termSlug = (summary?.cycle?.academicTerm ?? "cycle")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const fallbackName =
      type === "pdf"
        ? `bu-audit-summary-${termSlug}.pdf`
        : `bu-audit-observations-${termSlug}.csv`;

    try {
      await apiDownloadBlob(
        `/api/reports/cycle/${activeCycleId}/${type}`,
        fallbackName
      );
      toast.success(
        type === "pdf"
          ? "Executive PDF summary report downloaded."
          : "RFC-4180 CSV observations ledger downloaded."
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : `Failed to export ${type.toUpperCase()} report.`;
      toast.error(msg);
    } finally {
      setExportingType(null);
    }
  }

  return (
    <AppShell>
      {/* Integrated Top Bar on Warm Stone Parchment */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-[24px] font-semibold leading-tight tracking-[-0.015em] text-[#182230]">
                Academic Mock Audit Pipeline
              </h1>
              {summary?.cycle && (
                <CycleStatusBadge status={summary.cycle.status} />
              )}
            </div>
            <p className="mt-1 font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
              {summary?.cycle
                ? `${summary.cycle.academicTerm} · Window: ${formatShortDate(
                    summary.cycle.startDate
                  )} – ${formatShortDate(summary.cycle.endDate)}`
                : "Bahria University Quality Directorate · Islamabad E-8 Campus"}
            </p>
          </div>

          {/* Right Controls: Campus Switcher (SUPER_ADMIN) + Cycle Selector + Export Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="campus-selector"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
                >
                  Campus
                </label>
                <select
                  id="campus-selector"
                  value={selectedCampusId}
                  onChange={(e) => setSelectedCampusId(e.target.value)}
                  className="min-w-[180px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12.5px] font-medium text-[#182230] transition-colors focus:border-[#0D213D] focus:outline-none"
                >
                  <option value="">All Campuses ({campuses.length})</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.code}] {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label
                htmlFor="cycle-selector"
                className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
              >
                Cycle
              </label>
              <select
                id="cycle-selector"
                value={activeCycleId}
                disabled={cyclesLoading || cycles.length === 0}
                onChange={(e) => setSelectedCycleId(e.target.value)}
                className="min-w-[210px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12.5px] font-medium text-[#182230] transition-colors focus:border-[#0D213D] focus:outline-none disabled:opacity-60"
              >
                {cycles.length === 0 ? (
                  <option value="">No cycles available</option>
                ) : (
                  cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.academicTerm} — {c.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            {canExportReports && (
              <>
                <button
                  type="button"
                  disabled={!activeCycleId || exportingType !== null}
                  onClick={() => void handleExport("csv")}
                  className="inline-flex items-center gap-1.5 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-3 py-1.5 text-[12.5px] font-semibold text-[#182230] transition-colors duration-150 hover:border-[#0D213D] hover:bg-[#EFE5C8]/60 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E6250]" />
                  {exportingType === "csv" ? "Exporting..." : "Export CSV"}
                </button>

                <button
                  type="button"
                  disabled={!activeCycleId || exportingType !== null}
                  onClick={() => void handleExport("pdf")}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors duration-150 hover:bg-[#163156] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                >
                  {exportingType === "pdf" ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[#D4A017]" />
                  )}
                  {exportingType === "pdf"
                    ? "Generating..."
                    : "Generate Verifiable PDF"}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {summaryError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#A63232]/45 bg-[#F0DADA] px-4 py-3 text-[13px] text-[#8B2626]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {summaryErrorObj instanceof Error
                  ? summaryErrorObj.message
                  : "Failed to load dashboard summary from the NestJS backend."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refetchSummary()}
              className="inline-flex items-center gap-1.5 rounded border border-[#A63232]/45 bg-[#F4F0E6] px-2.5 py-1 text-[12px] font-semibold text-[#8B2626] hover:bg-[#EFEAE0] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Top Hero: 7-Stage Interactive Audit Pipeline Flowchart */}
        <PipelineFlowchart summary={summary} isLoading={summaryLoading} />

        {/* Campus Compliance Rollup Strip (SUPER_ADMIN · All Campuses View) */}
        {isSuperAdmin &&
          !selectedCampusId &&
          (summary?.campusComparison?.length ?? 0) > 0 && (
            <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-2.5">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#0D213D]" />
                  <h2 className="font-serif text-[16px] font-semibold text-[#182230]">
                    Multi-Campus Compliance Rollup
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                  Click any campus to drill down
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {summary?.campusComparison.map((campus) => (
                  <button
                    key={campus.campusId}
                    type="button"
                    onClick={() => setSelectedCampusId(campus.campusId)}
                    className="group flex flex-col justify-between rounded border border-[#CFC6B4] bg-[#EFEAE0]/70 p-3.5 text-left transition-colors hover:border-[#0D213D] hover:bg-[#EFE5C8]/45 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#F4F0E6]">
                          {campus.campusCode}
                        </span>
                        {campus.overdueCaps > 0 ? (
                          <OverdueBadge className="py-0 text-[9.5px]" />
                        ) : (
                          <span className="font-mono text-[10px] text-[#4F5B6B]">
                            {campus.city}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 truncate text-[13px] font-semibold text-[#182230] group-hover:text-[#0D213D]">
                        {campus.campusName}
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-baseline justify-between">
                        <span
                          className={cn(
                            "font-mono text-[18px] font-semibold tabular-nums",
                            campus.compliancePercent >= 80
                              ? "text-[#284436]"
                              : campus.compliancePercent >= 65
                              ? "text-[#0D213D]"
                              : "text-[#9A5B13]"
                          )}
                        >
                          {formatPercent(campus.compliancePercent)}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                          {campus.departmentCount} depts · {campus.openObservations} open
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-[#E2DACB]">
                        <div
                          style={{
                            width: `${Math.max(0, Math.min(100, campus.compliancePercent))}%`,
                          }}
                          className={cn(
                            "h-full",
                            campus.compliancePercent >= 80
                              ? "bg-[#3E6250]"
                              : campus.compliancePercent >= 65
                              ? "bg-[#0D213D]"
                              : "bg-[#9A5B13]"
                          )}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

        {/* Asymmetric 2-Column Body (66% Left / 34% Right) */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(330px,1fr)]">
          {/* Left Column (66%) */}
          <div className="min-w-0 space-y-5">
            <DepartmentBenchmarkCard
              cycleId={activeCycleId || null}
              departments={summary?.departmentCompliance ?? []}
              isLoading={summaryLoading}
            />

            <CycleTrendsCard
              trends={summary?.cycleTrends ?? []}
              isLoading={summaryLoading}
            />

            <PriorityObservationsCard
              observations={observationsResp?.items ?? []}
              isLoading={
                summaryLoading ||
                (Boolean(activeCycleId) && observationsLoading)
              }
            />
          </div>

          {/* Right Column (34%) */}
          <div className="min-w-0 space-y-5">
            <ReadinessAnchorCard
              summary={summary}
              isLoading={summaryLoading}
            />

            <ObservationsBreakdownCard
              summary={summary}
              isLoading={summaryLoading}
            />

            <RecentWorkflowCard
              logs={summary?.recentLogs ?? []}
              isLoading={summaryLoading}
            />
          </div>
        </div>
      </main>
    </AppShell>
  );
}
