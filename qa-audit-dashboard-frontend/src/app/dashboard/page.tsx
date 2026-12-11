"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { apiDownloadBlob, apiRequest, ApiError } from "@/lib/api";
import { formatShortDate } from "@/lib/utils";
import {
  AuditCycle,
  DashboardSummary,
  PaginatedObservationsResponse,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { CycleStatusBadge } from "@/components/ui/status-badge";
import { PipelineFlowchart } from "@/components/ui/pipeline-flowchart";
import { DepartmentBenchmarkCard } from "@/components/dashboard/department-benchmark-card";
import { PriorityObservationsCard } from "@/components/dashboard/priority-observations-card";
import { ReadinessAnchorCard } from "@/components/dashboard/readiness-anchor-card";
import { ObservationsBreakdownCard } from "@/components/dashboard/observations-breakdown-card";

export default function DashboardPage() {
  const { user, isAuthenticated } = useAuth();
  const [selectedCycleId, setSelectedCycleId] = useState<string>("");
  const [exportingType, setExportingType] = useState<"csv" | "pdf" | null>(
    null
  );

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
    queryKey: ["dashboard-summary", selectedCycleId || "default"],
    queryFn: () =>
      apiRequest<DashboardSummary>("/api/dashboard/summary", {
        params: selectedCycleId ? { cycleId: selectedCycleId } : undefined,
      }),
    enabled: isAuthenticated,
  });

  const activeCycleId = selectedCycleId || summary?.cycle?.id || "";

  // 3. Fetch observations for the Priority Observations & Overdue CAP Queue
  const { data: observationsResp, isLoading: observationsLoading } = useQuery({
    queryKey: ["dashboard-observations", activeCycleId],
    queryFn: () =>
      apiRequest<PaginatedObservationsResponse>("/api/observations", {
        params: {
          cycleId: activeCycleId,
          limit: 50,
          page: 1,
        },
      }),
    enabled: isAuthenticated && Boolean(activeCycleId),
  });

  const canExportReports = useMemo(
    () =>
      user?.role === UserRole.QA_ADMIN || user?.role === UserRole.AUDITOR,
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

          {/* Right Controls: Cycle Selector + Export Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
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
                    : "Generate PDF Report"}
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

        {/* Asymmetric 2-Column Body (66% Left / 34% Right) */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(330px,1fr)]">
          {/* Left Column (66%) */}
          <div className="min-w-0 space-y-5">
            <DepartmentBenchmarkCard
              cycleId={activeCycleId || null}
              departments={summary?.departmentCompliance ?? []}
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
          </div>
        </div>
      </main>
    </AppShell>
  );
}
