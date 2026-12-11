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
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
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

  const { data: campuses = [] } = useQuery({
    queryKey: ["campuses"],
    queryFn: () => apiRequest<Campus[]>("/api/campuses"),
    enabled: isAuthenticated && isSuperAdmin,
  });

  const { data: cycles = [], isLoading: cyclesLoading } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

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
          campusId:
            isSuperAdmin && selectedCampusId ? selectedCampusId : undefined,
        },
      }),
    enabled: isAuthenticated,
  });

  const activeCycleId = selectedCycleId || summary?.cycle?.id || "";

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
          campusId:
            isSuperAdmin && selectedCampusId ? selectedCampusId : undefined,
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
          ? "Executive SHA-256 verifiable PDF report downloaded."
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
      {/* Integrated Frosted Header */}
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
                Academic Mock Audit Pipeline
              </h1>
              {summary?.cycle && (
                <CycleStatusBadge status={summary.cycle.status} />
              )}
            </div>
            <p className="mt-1 font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
              {summary?.cycle
                ? `${summary.cycle.academicTerm} · Window: ${formatShortDate(
                    summary.cycle.startDate
                  )} – ${formatShortDate(summary.cycle.endDate)}`
                : "Bahria University Quality Directorate · Multi-Campus Portal"}
            </p>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="campus-selector"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]"
                >
                  Campus
                </label>
                <select
                  id="campus-selector"
                  value={selectedCampusId}
                  onChange={(e) => setSelectedCampusId(e.target.value)}
                  className="tactile-input min-w-[180px] px-3 py-1.5 text-[12.5px] font-medium"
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
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]"
              >
                Cycle
              </label>
              <select
                id="cycle-selector"
                value={activeCycleId}
                disabled={cyclesLoading || cycles.length === 0}
                onChange={(e) => setSelectedCycleId(e.target.value)}
                className="tactile-input min-w-[215px] px-3 py-1.5 text-[12.5px] font-medium disabled:opacity-60"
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
                <Button
                  variant="secondary"
                  size="md"
                  disabled={!activeCycleId || exportingType !== null}
                  loading={exportingType === "csv"}
                  onClick={() => void handleExport("csv")}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                  Export CSV
                </Button>

                <Button
                  variant="primary"
                  size="md"
                  disabled={!activeCycleId || exportingType !== null}
                  loading={exportingType === "pdf"}
                  onClick={() => void handleExport("pdf")}
                >
                  {exportingType === "pdf" ? (
                    <Download className="h-3.5 w-3.5" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[#E2AE36]" />
                  )}
                  Generate Verifiable PDF
                </Button>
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] px-5 py-3.5 text-[13px] text-[var(--status-danger)]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {summaryErrorObj instanceof Error
                  ? summaryErrorObj.message
                  : "Failed to load dashboard summary from the NestJS backend."}
              </span>
            </div>
            <Button
              variant="danger-outline"
              size="xs"
              onClick={() => void refetchSummary()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}

        {/* Top Hero: 7-Stage Interactive Audit Pipeline Flowchart */}
        <PipelineFlowchart summary={summary} isLoading={summaryLoading} />

        {/* Campus Compliance Rollup Strip (SUPER_ADMIN · All Campuses View) */}
        {isSuperAdmin &&
          !selectedCampusId &&
          (summary?.campusComparison?.length ?? 0) > 0 && (
            <GlassCard className="overflow-hidden animate-glass-enter">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
                  <h2 className="font-serif text-[17px] font-semibold text-[var(--ink-primary)]">
                    Multi-Campus Compliance Rollup
                  </h2>
                </div>
                <span className="font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                  Click any campus to drill down
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {summary?.campusComparison.map((campus) => (
                  <button
                    key={campus.campusId}
                    type="button"
                    onClick={() => setSelectedCampusId(campus.campusId)}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] p-3.5 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-sky)] active:scale-[0.985] cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                          {campus.campusCode}
                        </span>
                        {campus.overdueCaps > 0 ? (
                          <OverdueBadge className="py-0 text-[9.5px]" />
                        ) : (
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            {campus.city}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 truncate text-[13px] font-semibold text-[var(--ink-primary)]">
                        {campus.campusName}
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-baseline justify-between">
                        <span
                          className={cn(
                            "font-mono text-[18px] font-semibold tabular-nums",
                            campus.compliancePercent >= 80
                              ? "text-[var(--status-ok)]"
                              : campus.compliancePercent >= 65
                              ? "text-[var(--brand-navy)] dark:text-[var(--brand-sky)]"
                              : "text-[var(--status-warn)]"
                          )}
                        >
                          {formatPercent(campus.compliancePercent)}
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                          {campus.departmentCount} depts ·{" "}
                          {campus.openObservations} open
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--glass-recessed)]">
                        <div
                          style={{
                            width: `${Math.max(0, Math.min(100, campus.compliancePercent))}%`,
                          }}
                          className={cn(
                            "h-full rounded-full transition-all duration-200",
                            campus.compliancePercent >= 80
                              ? "bg-[var(--status-ok)]"
                              : campus.compliancePercent >= 65
                              ? "bg-[var(--brand-sky)]"
                              : "bg-[var(--status-warn)]"
                          )}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </GlassCard>
          )}

        {/* Asymmetric 2-Column Body (66% Left / 34% Right) */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]">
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
