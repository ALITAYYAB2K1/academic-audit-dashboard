"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiRequest } from "@/lib/api";
import { cn, formatShortDate } from "@/lib/utils";
import {
  AuditCycle,
  Campus,
  Department,
  ObservationSeverity,
  ObservationStatus,
  PaginatedObservationsResponse,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import {
  ObservationStatusBadge,
  OverdueBadge,
  SeverityBadge,
} from "@/components/ui/status-badge";

function ObservationsContent() {
  const { user, isAuthenticated } = useAuth();
  const searchParams = useSearchParams();

  const initialStatus = searchParams.get("status") ?? "";
  const initialOverdue = searchParams.get("overdueOnly") === "true";
  const initialSeverity = searchParams.get("severity") ?? "";

  const [cycleId, setCycleId] = useState<string>("");
  const [campusId, setCampusId] = useState<string>("");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [severity, setSeverity] = useState<string>(initialSeverity);
  const [status, setStatus] = useState<string>(initialStatus);
  const [overdueOnly, setOverdueOnly] = useState<boolean>(initialOverdue);
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const limit = 12;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  const canFilterDept =
    isSuperAdmin ||
    user?.role === UserRole.CAMPUS_ADMIN ||
    user?.role === UserRole.AUDITOR;

  const { data: campuses = [] } = useQuery({
    queryKey: ["campuses"],
    queryFn: () => apiRequest<Campus[]>("/api/campuses"),
    enabled: isAuthenticated && isSuperAdmin,
  });

  const { data: cycles = [] } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/api/departments"),
    enabled: isAuthenticated && canFilterDept,
  });

  const { data: obsResp, isLoading } = useQuery({
    queryKey: [
      "observations",
      {
        cycleId,
        campusId,
        departmentId,
        severity,
        status,
        overdueOnly,
        search: debouncedSearch,
        page,
        limit,
      },
    ],
    queryFn: () =>
      apiRequest<PaginatedObservationsResponse>("/api/observations", {
        params: {
          cycleId: cycleId || undefined,
          campusId: isSuperAdmin && campusId ? campusId : undefined,
          departmentId: departmentId || undefined,
          severity: severity || undefined,
          status: status || undefined,
          overdueOnly: overdueOnly ? true : undefined,
          search: debouncedSearch || undefined,
          page,
          limit,
        },
      }),
    enabled: isAuthenticated,
  });

  const items = obsResp?.items ?? [];
  const meta = obsResp?.meta ?? { total: 0, page: 1, limit, totalPages: 0 };

  const hasActiveFilters = Boolean(
    cycleId ||
      campusId ||
      departmentId ||
      severity ||
      status ||
      overdueOnly ||
      searchInput
  );

  function clearFilters() {
    setCycleId("");
    setCampusId("");
    setDepartmentId("");
    setSeverity("");
    setStatus("");
    setOverdueOnly(false);
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  }

  return (
    <AppShell>
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
              Observations &amp; CAP Register
            </h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
              Track audit non-conformities, corrective action submissions,
              overdue escalations, and verification closures.
            </p>
          </div>

          <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-3 py-1 font-mono text-[11.5px] font-semibold text-[var(--ink-primary)] tabular-nums">
            {meta.total} total finding{meta.total === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {/* Filter Toolbar */}
        <GlassCard padded className="animate-glass-enter">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Criterion code, title, description..."
                  className="tactile-input w-full py-1.5 pl-8 pr-3 text-[12.5px]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Audit Cycle
              </label>
              <select
                value={cycleId}
                onChange={(e) => {
                  setCycleId(e.target.value);
                  setPage(1);
                }}
                className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
              >
                <option value="">All Cycles</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.academicTerm} — {c.title}
                  </option>
                ))}
              </select>
            </div>

            {isSuperAdmin && (
              <div>
                <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Campus
                </label>
                <select
                  value={campusId}
                  onChange={(e) => {
                    setCampusId(e.target.value);
                    setPage(1);
                  }}
                  className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
                >
                  <option value="">All Campuses</option>
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.code}] {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {canFilterDept && (
              <div>
                <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Department
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setPage(1);
                  }}
                  className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.code}] {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => {
                  setSeverity(e.target.value);
                  setPage(1);
                }}
                className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
              >
                <option value="">All Severities</option>
                <option value={ObservationSeverity.MAJOR_NC}>Major NC</option>
                <option value={ObservationSeverity.MINOR_NC}>Minor NC</option>
                <option value={ObservationSeverity.OFI}>OFI</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Workflow Status
              </label>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
              >
                <option value="">All Statuses</option>
                <option value={ObservationStatus.OPEN}>Open</option>
                <option value={ObservationStatus.CAP_SUBMITTED}>
                  CAP Submitted
                </option>
                <option value={ObservationStatus.REOPENED}>Reopened</option>
                <option value={ObservationStatus.VERIFIED_CLOSED}>
                  Verified Closed
                </option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-glass)] pt-3.5">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <button
                type="button"
                role="switch"
                aria-checked={overdueOnly}
                onClick={() => {
                  setOverdueOnly((prev) => !prev);
                  setPage(1);
                }}
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer",
                  overdueOnly
                    ? "border-[var(--status-danger)] bg-[var(--status-danger)]"
                    : "border-[var(--border-glass-strong)] bg-[var(--glass-recessed)]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-[#FAF6EE] shadow-xs transition-transform duration-150",
                    overdueOnly ? "translate-x-4" : "translate-x-0.5"
                  )}
                />
              </button>
              <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                Overdue CAPs Only
              </span>
            </label>

            {hasActiveFilters && (
              <Button variant="secondary" size="xs" onClick={clearFilters}>
                <X className="h-3 w-3" />
                Reset Filters
              </Button>
            )}
          </div>
        </GlassCard>

        {/* Paginated Frosted Glass Table */}
        <GlassCard className="overflow-hidden animate-glass-enter">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 rounded-xl border border-[var(--border-glass)] skeleton-parchment"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <CheckCircle2 className="h-8 w-8 text-[var(--status-ok)]" />
              <p className="mt-2.5 text-[14px] font-semibold text-[var(--ink-primary)]">
                No observations match your current filters
              </p>
              <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                Adjust the filter toolbar or reset to inspect all audit
                findings.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      <th className="w-24 px-4 py-3">Criterion</th>
                      <th className="px-4 py-3">Observation Title</th>
                      <th className="w-36 px-4 py-3">Campus / Dept</th>
                      <th className="w-28 px-4 py-3">Severity</th>
                      <th className="w-36 px-4 py-3">Status</th>
                      <th className="w-36 px-4 py-3">CAP Target</th>
                      <th className="w-20 px-4 py-3">Rev</th>
                      <th className="w-24 px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-glass)] text-[12.5px]">
                    {items.map((obs) => (
                      <tr
                        key={obs.id}
                        className={cn(
                          "transition-colors hover:bg-[var(--glass-hover)]",
                          obs.isOverdue && "bg-[var(--status-danger-soft)]/40"
                        )}
                      >
                        <td
                          className={cn(
                            "px-4 py-3.5 align-top",
                            obs.isOverdue &&
                              "border-l-[3px] border-l-[var(--status-danger)]"
                          )}
                        >
                          <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                            {obs.criterion.code}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <Link
                            href={`/observations/${obs.id}`}
                            className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-sky)] hover:underline"
                          >
                            {obs.title}
                          </Link>
                          <div className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--ink-secondary)]">
                            {obs.description}
                          </div>
                          {(obs.carriedFromObservationId ||
                            obs.cap?.escalatedAt) && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {obs.carriedFromObservationId && (
                                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2 py-0 font-mono text-[9.5px] font-semibold text-[var(--brand-gold)]">
                                  Carried Forward
                                </span>
                              )}
                              {obs.cap?.escalatedAt && (
                                <span className="rounded-full bg-[var(--status-danger)] px-2 py-0 font-mono text-[9.5px] font-semibold text-[#FAF6EE]">
                                  ESCALATED
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1">
                            {obs.department.campus?.code && (
                              <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                                {obs.department.campus.code}
                              </span>
                            )}
                            <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                              {obs.department.code}
                            </span>
                          </div>
                          {obs.program && (
                            <div className="mt-1.5">
                              <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--status-ok)]">
                                {obs.program.code}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <SeverityBadge severity={obs.severity} />
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <ObservationStatusBadge status={obs.status} />
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {obs.cap ? (
                            <div className="space-y-1">
                              <div
                                className={cn(
                                  "font-mono text-[11.5px] font-semibold tabular-nums",
                                  obs.isOverdue
                                    ? "text-[var(--status-danger)]"
                                    : "text-[var(--ink-primary)]"
                                )}
                              >
                                {formatShortDate(obs.cap.targetDate)}
                              </div>
                              {obs.isOverdue && (
                                <OverdueBadge className="py-0 text-[9.5px]" />
                              )}
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                              Pending
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                          {obs.cap ? `Rev #${obs.cap.revisionCount}` : "—"}
                        </td>

                        <td className="px-4 py-3.5 text-right align-top">
                          <Link
                            href={`/observations/${obs.id}`}
                            className="inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold text-[var(--brand-navy)] dark:text-[var(--brand-sky)] hover:text-[var(--brand-gold)]"
                          >
                            Inspect
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-glass)] bg-[var(--glass-recessed)]/55 px-5 py-3">
                <span className="font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                  Page {meta.page} of {Math.max(meta.totalPages, 1)} ·{" "}
                  {meta.total} findings
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </GlassCard>
      </main>
    </AppShell>
  );
}

export default function ObservationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-6">
          <div className="h-10 w-64 rounded-xl skeleton-parchment" />
          <div className="mt-5 h-32 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
          <div className="mt-5 h-80 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
        </div>
      }
    >
      <ObservationsContent />
    </Suspense>
  );
}
