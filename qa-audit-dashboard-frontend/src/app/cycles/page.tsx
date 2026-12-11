"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiRequest } from "@/lib/api";
import { cn, formatFullDate, formatShortDate } from "@/lib/utils";
import {
  AuditCycle,
  CycleStatus,
  Department,
  User,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { CycleStatusBadge } from "@/components/ui/status-badge";

const NEXT_STATUS_MAP: Record<
  CycleStatus,
  { next: CycleStatus; label: string } | null
> = {
  [CycleStatus.DRAFT]: { next: CycleStatus.ACTIVE, label: "Activate Cycle" },
  [CycleStatus.ACTIVE]: {
    next: CycleStatus.COMPLETED,
    label: "Mark Completed",
  },
  [CycleStatus.COMPLETED]: { next: CycleStatus.ARCHIVED, label: "Archive" },
  [CycleStatus.ARCHIVED]: null,
};

export default function CyclesPage() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin =
    user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.CAMPUS_ADMIN;

  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"criteria" | "assignments">(
    "criteria"
  );

  // Modals
  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [addCriterionOpen, setAddCriterionOpen] = useState(false);

  // Create Cycle Form
  const [cycleTitle, setCycleTitle] = useState("");
  const [academicTerm, setAcademicTerm] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cycleFormError, setCycleFormError] = useState<string | null>(null);

  // Add Criterion Form
  const [critCode, setCritCode] = useState("");
  const [critCategory, setCritCategory] = useState("");
  const [critTitle, setCritTitle] = useState("");
  const [critDescription, setCritDescription] = useState("");
  const [critSortOrder, setCritSortOrder] = useState("1");

  // Inline Assignment Form
  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignAuditorId, setAssignAuditorId] = useState("");

  // Queries
  const { data: cycles = [], isLoading: cyclesLoading } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

  const effectiveCycleId = useMemo(() => {
    if (selectedCycleId && cycles.some((c) => c.id === selectedCycleId)) {
      return selectedCycleId;
    }
    const active = cycles.find((c) => c.status === CycleStatus.ACTIVE);
    return active?.id ?? cycles[0]?.id ?? null;
  }, [cycles, selectedCycleId]);

  const { data: cycleDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["cycle-detail", effectiveCycleId],
    queryFn: () => apiRequest<AuditCycle>(`/api/cycles/${effectiveCycleId}`),
    enabled: isAuthenticated && Boolean(effectiveCycleId),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: () => apiRequest<Department[]>("/api/departments"),
    enabled: isAuthenticated && isAdmin,
  });

  const { data: auditors = [] } = useQuery({
    queryKey: ["users", UserRole.AUDITOR],
    queryFn: () =>
      apiRequest<User[]>("/api/auth/users", {
        params: { role: UserRole.AUDITOR },
      }),
    enabled: isAuthenticated && isAdmin,
  });

  // Mutations
  const createCycleMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      academicTerm: string;
      startDate: string;
      endDate: string;
    }) =>
      apiRequest<AuditCycle>("/api/cycles", {
        method: "POST",
        body: payload,
      }),
    onSuccess: (created) => {
      toast.success(`Audit cycle "${created.title}" created.`);
      setCreateCycleOpen(false);
      setCycleTitle("");
      setAcademicTerm("");
      setStartDate("");
      setEndDate("");
      setCycleFormError(null);
      setSelectedCycleId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : "Failed to create audit cycle.";
      setCycleFormError(msg);
      toast.error(msg);
    },
  });

  const transitionStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: CycleStatus }) =>
      apiRequest<AuditCycle>(`/api/cycles/${id}/status`, {
        method: "PATCH",
        body: { status },
      }),
    onSuccess: (updated) => {
      toast.success(`Cycle moved to ${updated.status}.`);
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", updated.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to transition cycle status."
      );
    },
  });

  const addCriterionMutation = useMutation({
    mutationFn: (payload: {
      code: string;
      category: string;
      title: string;
      description: string;
      sortOrder: number;
    }) =>
      apiRequest(`/api/cycles/${effectiveCycleId}/criteria`, {
        method: "POST",
        body: payload,
      }),
    onSuccess: () => {
      toast.success("Checklist criterion added.");
      setAddCriterionOpen(false);
      setCritCode("");
      setCritCategory("");
      setCritTitle("");
      setCritDescription("");
      setCritSortOrder(String((cycleDetail?.criteria?.length ?? 0) + 2));
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to add criterion."
      );
    },
  });

  const deleteCriterionMutation = useMutation({
    mutationFn: (criterionId: string) =>
      apiRequest(`/api/cycles/${effectiveCycleId}/criteria/${criterionId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Criterion removed from checklist.");
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(
          err.message ||
            "Cannot delete criterion because ratings, evidence, or observations already exist."
        );
      } else {
        toast.error(
          err instanceof ApiError ? err.message : "Failed to delete criterion."
        );
      }
    },
  });

  const addAssignmentMutation = useMutation({
    mutationFn: (payload: { departmentId: string; auditorId: string }) =>
      apiRequest(`/api/cycles/${effectiveCycleId}/assignments`, {
        method: "POST",
        body: payload,
      }),
    onSuccess: () => {
      toast.success("Auditor assigned to department.");
      setAssignDeptId("");
      setAssignAuditorId("");
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to assign auditor."
      );
    },
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      apiRequest(
        `/api/cycles/${effectiveCycleId}/assignments/${assignmentId}`,
        { method: "DELETE" }
      ),
    onSuccess: () => {
      toast.success("Auditor assignment removed.");
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to remove assignment."
      );
    },
  });

  function handleCreateCycleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCycleFormError(null);
    if (!cycleTitle.trim() || !academicTerm.trim() || !startDate || !endDate) {
      setCycleFormError("All fields are required.");
      return;
    }
    if (new Date(endDate) <= new Date(startDate)) {
      setCycleFormError("End date must be strictly after start date.");
      return;
    }
    createCycleMutation.mutate({
      title: cycleTitle.trim(),
      academicTerm: academicTerm.trim(),
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
    });
  }

  function handleAddCriterionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !critCode.trim() ||
      !critCategory.trim() ||
      !critTitle.trim() ||
      !critDescription.trim()
    ) {
      toast.error("Please fill in all criterion fields.");
      return;
    }
    addCriterionMutation.mutate({
      code: critCode.trim().toUpperCase(),
      category: critCategory.trim(),
      title: critTitle.trim(),
      description: critDescription.trim(),
      sortOrder: Math.max(0, Number.parseInt(critSortOrder, 10) || 1),
    });
  }

  function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignDeptId || !assignAuditorId) {
      toast.error("Select both a department and an auditor.");
      return;
    }
    addAssignmentMutation.mutate({
      departmentId: assignDeptId,
      auditorId: assignAuditorId,
    });
  }

  const criteriaList = cycleDetail?.criteria ?? [];
  const assignmentsList = cycleDetail?.assignments ?? [];

  return (
    <AppShell>
      {/* Top Integrated Bar */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-[24px] font-semibold leading-tight tracking-[-0.015em] text-[#182230]">
              Audit Cycles &amp; Checklist Planning
            </h1>
            <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
              Manage HEC mock audit windows, institutional criteria, and auditor-department scope.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setCreateCycleOpen(true)}
              className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors duration-150 hover:bg-[#163156] cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[#D4A017]" />
              Create Audit Cycle
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {/* Selectable Cycle Cards Strip */}
        <section aria-label="Audit Cycles">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
              Audit Cycles ({cycles.length})
            </span>
          </div>

          {cyclesLoading ? (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-36 rounded-md border border-[#CFC6B4] parchment-skeleton"
                />
              ))}
            </div>
          ) : cycles.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-6 py-12 text-center">
              <CalendarRange className="h-8 w-8 text-[#4F5B6B]/60" />
              <p className="mt-2.5 text-[14px] font-semibold text-[#182230]">
                No audit cycles configured yet
              </p>
              <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
                Create your first academic term cycle to define HEC criteria and auditor assignments.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setCreateCycleOpen(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-[#D4A017]" />
                  Create Audit Cycle
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {cycles.map((cycle) => {
                const isSelected = cycle.id === effectiveCycleId;
                const transition = NEXT_STATUS_MAP[cycle.status];

                return (
                  <div
                    key={cycle.id}
                    onClick={() => setSelectedCycleId(cycle.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedCycleId(cycle.id);
                      }
                    }}
                    className={cn(
                      "flex flex-col justify-between rounded-md bg-[#F4F0E6] p-4 text-left transition-colors duration-150 cursor-pointer",
                      isSelected
                        ? "border-[1.5px] border-[#0D213D] border-t-[3px] border-t-[#B8860B]"
                        : "border border-[#CFC6B4] hover:border-[#B5AA95] hover:bg-[#EFEAE0]/60"
                    )}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-[#4F5B6B]">
                            {cycle.academicTerm}
                          </span>
                          <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#0D213D]">
                            {cycle.campus?.code ?? "ALL CAMPUSES"}
                          </span>
                        </div>
                        <CycleStatusBadge status={cycle.status} />
                      </div>
                      <h2 className="mt-1.5 font-serif text-[17px] font-semibold leading-snug text-[#182230]">
                        {cycle.title}
                      </h2>
                      <div className="mt-1.5 font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
                        {formatShortDate(cycle.startDate)} –{" "}
                        {formatFullDate(cycle.endDate)}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#CFC6B4] pt-3">
                      <div className="flex items-center gap-3 font-mono text-[11px] text-[#4F5B6B] tabular-nums">
                        <span>{cycle._count?.criteria ?? 0} criteria</span>
                        <span>·</span>
                        <span>{cycle._count?.assignments ?? 0} assigned</span>
                      </div>

                      {isAdmin && transition && (
                        <button
                          type="button"
                          disabled={transitionStatusMutation.isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            transitionStatusMutation.mutate({
                              id: cycle.id,
                              status: transition.next,
                            });
                          }}
                          className="rounded border border-[#0D213D] bg-[#EFEAE0] px-2.5 py-1 text-[11px] font-semibold text-[#0D213D] transition-colors hover:bg-[#0D213D] hover:text-[#F4F0E6] disabled:opacity-50 cursor-pointer"
                        >
                          {transition.label}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Selected Cycle Tabbed Panel */}
        {effectiveCycleId && (
          <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            {/* Tab Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3">
              <div className="flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#E2DACB] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("criteria")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                    activeTab === "criteria"
                      ? "bg-[#0D213D] text-[#F4F0E6]"
                      : "text-[#4F5B6B] hover:text-[#182230]"
                  )}
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  Checklist Criteria
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    ({criteriaList.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("assignments")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                    activeTab === "assignments"
                      ? "bg-[#0D213D] text-[#F4F0E6]"
                      : "text-[#4F5B6B] hover:text-[#182230]"
                  )}
                >
                  <Users className="h-3.5 w-3.5" />
                  Auditor Assignments
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    ({assignmentsList.length})
                  </span>
                </button>
              </div>

              {isAdmin && activeTab === "criteria" && (
                <button
                  type="button"
                  onClick={() => {
                    setCritSortOrder(String(criteriaList.length + 1));
                    setAddCriterionOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3 py-1.5 text-[12px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D4A017]" />
                  Add Criterion
                </button>
              )}
            </div>

            {/* Tab Content */}
            {detailLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 rounded border border-[#CFC6B4] parchment-skeleton"
                  />
                ))}
              </div>
            ) : activeTab === "criteria" ? (
              criteriaList.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-[13.5px] font-semibold text-[#182230]">
                    No checklist criteria in this cycle
                  </p>
                  <p className="mt-1 text-[12px] text-[#4F5B6B]">
                    Add HEC standards and criterion codes so departments can upload evidence.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                        <th className="w-16 px-4 py-2.5">Order</th>
                        <th className="w-28 px-4 py-2.5">Code</th>
                        <th className="w-40 px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Requirement Specification</th>
                        {isAdmin && (
                          <th className="w-24 px-4 py-2.5 text-right">Action</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#CFC6B4] text-[12.5px]">
                      {criteriaList.map((crit) => (
                        <tr
                          key={crit.id}
                          className="transition-colors hover:bg-[#EFEAE0]/70"
                        >
                          <td className="px-4 py-3 align-top font-mono text-[12px] text-[#4F5B6B] tabular-nums">
                            {String(crit.sortOrder).padStart(2, "0")}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11.5px] font-medium text-[#0D213D]">
                              {crit.code}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className="rounded border border-[#B8860B]/35 bg-[#EFE5C8]/70 px-2 py-0.5 text-[11px] font-semibold text-[#7A5907]">
                              {crit.category}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="font-semibold text-[#182230]">
                              {crit.title}
                            </div>
                            <p className="mt-1 text-[12px] leading-relaxed text-[#4F5B6B]">
                              {crit.description}
                            </p>
                          </td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-right align-top">
                              <button
                                type="button"
                                disabled={deleteCriterionMutation.isPending}
                                onClick={() =>
                                  deleteCriterionMutation.mutate(crit.id)
                                }
                                title="Delete criterion"
                                className="inline-flex items-center gap-1 rounded border border-[#A63232]/35 bg-[#F0DADA]/65 px-2 py-1 text-[11px] font-semibold text-[#8B2626] transition-colors hover:bg-[#A63232] hover:text-[#F4F0E6] disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div>
                {/* Admin Inline Assignment Form */}
                {isAdmin && (
                  <form
                    onSubmit={handleAssignSubmit}
                    className="flex flex-wrap items-end gap-3 border-b border-[#CFC6B4] bg-[#E2DACB]/45 px-5 py-4"
                  >
                    <div className="min-w-[200px] flex-1">
                      <label
                        htmlFor="assign-dept"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
                      >
                        Department
                      </label>
                      <select
                        id="assign-dept"
                        value={assignDeptId}
                        onChange={(e) => setAssignDeptId(e.target.value)}
                        className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                      >
                        <option value="">Select department...</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            [{d.code}] {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-[200px] flex-1">
                      <label
                        htmlFor="assign-auditor"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]"
                      >
                        Lead Auditor
                      </label>
                      <select
                        id="assign-auditor"
                        value={assignAuditorId}
                        onChange={(e) => setAssignAuditorId(e.target.value)}
                        className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                      >
                        <option value="">Select auditor...</option>
                        {auditors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.fullName} ({a.email})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={addAssignmentMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-[#D4A017]" />
                      {addAssignmentMutation.isPending
                        ? "Assigning..."
                        : "Assign Auditor"}
                    </button>
                  </form>
                )}

                {assignmentsList.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-[13.5px] font-semibold text-[#182230]">
                      No auditor assignments yet
                    </p>
                    <p className="mt-1 text-[12px] text-[#4F5B6B]">
                      Assign auditors to academic departments to unlock checklist scoring.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                          <th className="px-4 py-2.5">Department</th>
                          <th className="px-4 py-2.5">Assigned Auditor</th>
                          <th className="px-4 py-2.5">Assigned Date</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#CFC6B4] text-[12.5px]">
                        {assignmentsList.map((asgn) => (
                          <tr
                            key={asgn.id}
                            className="transition-colors hover:bg-[#EFEAE0]/70"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#0D213D]">
                                  {asgn.department?.code ?? "DEPT"}
                                </span>
                                <span className="font-semibold text-[#182230]">
                                  {asgn.department?.name ?? asgn.departmentId}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-medium text-[#182230]">
                                {asgn.auditor?.fullName ?? asgn.auditorId}
                              </div>
                              <div className="font-mono text-[11px] text-[#4F5B6B]">
                                {asgn.auditor?.email}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
                              {formatFullDate(asgn.assignedAt)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Link
                                  href={`/audit/${effectiveCycleId}/${asgn.departmentId}`}
                                  className="inline-flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1 text-[11.5px] font-semibold text-[#0D213D] transition-colors hover:border-[#0D213D] hover:bg-[#0D213D] hover:text-[#F4F0E6]"
                                >
                                  Open Audit
                                  <ArrowRight className="h-3 w-3" />
                                </Link>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={
                                      deleteAssignmentMutation.isPending
                                    }
                                    onClick={() =>
                                      deleteAssignmentMutation.mutate(asgn.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-[#A63232]/35 bg-[#F0DADA]/65 px-2 py-1 text-[11px] font-semibold text-[#8B2626] hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Create Audit Cycle Modal */}
      {createCycleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Create Audit Cycle
              </h2>
              <button
                type="button"
                onClick={() => setCreateCycleOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] hover:text-[#182230] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCycleSubmit} className="space-y-4 p-5">
              {cycleFormError && (
                <div className="rounded border border-[#A63232]/40 bg-[#F0DADA] px-3 py-2 text-[12px] text-[#8B2626]">
                  {cycleFormError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Cycle Title
                </label>
                <input
                  type="text"
                  required
                  value={cycleTitle}
                  onChange={(e) => setCycleTitle(e.target.value)}
                  placeholder="e.g., Fall 2026 Academic Mock Audit"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Academic Term
                </label>
                <input
                  type="text"
                  required
                  value={academicTerm}
                  onChange={(e) => setAcademicTerm(e.target.value)}
                  placeholder="e.g., Fall 2026"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateCycleOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] hover:bg-[#E2DACB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCycleMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#D4A017]" />
                  {createCycleMutation.isPending ? "Creating..." : "Create Cycle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Criterion Modal */}
      {addCriterionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Add Checklist Criterion
              </h2>
              <button
                type="button"
                onClick={() => setAddCriterionOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] hover:text-[#182230] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddCriterionSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Code
                  </label>
                  <input
                    type="text"
                    required
                    value={critCode}
                    onChange={(e) => setCritCode(e.target.value)}
                    placeholder="CR-09"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={critSortOrder}
                    onChange={(e) => setCritSortOrder(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Category
                  </label>
                  <input
                    type="text"
                    required
                    value={critCategory}
                    onChange={(e) => setCritCategory(e.target.value)}
                    placeholder="Curriculum"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Criterion Title
                </label>
                <input
                  type="text"
                  required
                  value={critTitle}
                  onChange={(e) => setCritTitle(e.target.value)}
                  placeholder="Course File Moderation & OBE Mapping"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Verification Requirement
                </label>
                <textarea
                  rows={3}
                  required
                  value={critDescription}
                  onChange={(e) => setCritDescription(e.target.value)}
                  placeholder="Describe the required academic evidence and HEC audit standard..."
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddCriterionOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] hover:bg-[#E2DACB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addCriterionMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D4A017]" />
                  {addCriterionMutation.isPending
                    ? "Saving..."
                    : "Save Criterion"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
