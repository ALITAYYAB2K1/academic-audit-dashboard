"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CopyPlus,
  Forward,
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
  Campus,
  ChecklistTemplate,
  CycleStatus,
  Department,
  User,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { CycleStatusBadge, WeightBadge } from "@/components/ui/status-badge";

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
  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  const isAdmin = isSuperAdmin || user?.role === UserRole.CAMPUS_ADMIN;

  const [mainTab, setMainTab] = useState<"cycles" | "templates">("cycles");
  const [selectedCycleId, setSelectedCycleId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"criteria" | "assignments">(
    "criteria"
  );
  const [expandedTemplates, setExpandedTemplates] = useState<
    Record<string, boolean>
  >({});

  // Modals
  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [addCriterionOpen, setAddCriterionOpen] = useState(false);
  const [cloneTemplateOpen, setCloneTemplateOpen] = useState(false);
  const [carryForwardOpen, setCarryForwardOpen] = useState(false);
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false);

  // Create Cycle Form
  const [cycleTitle, setCycleTitle] = useState("");
  const [academicTerm, setAcademicTerm] = useState("");
  const [cycleCampusId, setCycleCampusId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cycleFormError, setCycleFormError] = useState<string | null>(null);

  // Add Criterion Form
  const [critCode, setCritCode] = useState("");
  const [critCategory, setCritCategory] = useState("");
  const [critTitle, setCritTitle] = useState("");
  const [critDescription, setCritDescription] = useState("");
  const [critWeight, setCritWeight] = useState("1");
  const [critSortOrder, setCritSortOrder] = useState("1");

  // Clone Template & Carry Forward Form
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [sourceCycleId, setSourceCycleId] = useState("");

  // Create Custom Template Form
  const [tplCode, setTplCode] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplBody, setTplBody] = useState("HEC");
  const [tplDesc, setTplDesc] = useState("");
  const [tplFirstCode, setTplFirstCode] = useState("CR-01");
  const [tplFirstCategory, setTplFirstCategory] = useState("Curriculum");
  const [tplFirstTitle, setTplFirstTitle] = useState("");
  const [tplFirstDesc, setTplFirstDesc] = useState("");
  const [tplFirstWeight, setTplFirstWeight] = useState("2");

  // Inline Assignment Form
  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignAuditorId, setAssignAuditorId] = useState("");

  // Queries
  const { data: cycles = [], isLoading: cyclesLoading } = useQuery({
    queryKey: ["cycles"],
    queryFn: () => apiRequest<AuditCycle[]>("/api/cycles"),
    enabled: isAuthenticated,
  });

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ["templates"],
    queryFn: () => apiRequest<ChecklistTemplate[]>("/api/templates"),
    enabled: isAuthenticated,
  });

  const { data: campuses = [] } = useQuery({
    queryKey: ["campuses"],
    queryFn: () => apiRequest<Campus[]>("/api/campuses"),
    enabled: isAuthenticated && isSuperAdmin,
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
    mutationFn: () =>
      apiRequest<AuditCycle>("/api/cycles", {
        method: "POST",
        body: {
          title: cycleTitle.trim(),
          academicTerm: academicTerm.trim(),
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          campusId:
            isSuperAdmin && cycleCampusId ? cycleCampusId : undefined,
        },
      }),
    onSuccess: (created) => {
      toast.success(`Audit cycle "${created.title}" created.`);
      setCreateCycleOpen(false);
      setCycleTitle("");
      setAcademicTerm("");
      setCycleCampusId("");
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

  const cloneTemplateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        templateCode: string;
        clonedCount: number;
        skippedCount: number;
      }>(`/api/cycles/${effectiveCycleId}/clone-template`, {
        method: "POST",
        body: { templateId: selectedTemplateId },
      }),
    onSuccess: (res) => {
      toast.success(
        `Cloned ${res.clonedCount} weighted criteria from ${res.templateCode}${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ""
        }.`
      );
      setCloneTemplateOpen(false);
      setSelectedTemplateId("");
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["cycles"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to clone template."
      );
    },
  });

  const carryForwardMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ carriedCount: number; skippedCount: number }>(
        `/api/cycles/${effectiveCycleId}/carry-forward`,
        {
          method: "POST",
          body: { sourceCycleId },
        }
      ),
    onSuccess: (res) => {
      toast.success(
        `Carried forward ${res.carriedCount} open finding${
          res.carriedCount === 1 ? "" : "s"
        }${res.skippedCount > 0 ? ` (${res.skippedCount} already present)` : ""}.`
      );
      setCarryForwardOpen(false);
      setSourceCycleId("");
      void queryClient.invalidateQueries({
        queryKey: ["cycle-detail", effectiveCycleId],
      });
      void queryClient.invalidateQueries({ queryKey: ["observations"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to carry forward observations."
      );
    },
  });

  const addCriterionMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/cycles/${effectiveCycleId}/criteria`, {
        method: "POST",
        body: {
          code: critCode.trim().toUpperCase(),
          category: critCategory.trim(),
          title: critTitle.trim(),
          description: critDescription.trim(),
          weight: Number.parseInt(critWeight, 10) || 1,
          sortOrder: Math.max(0, Number.parseInt(critSortOrder, 10) || 1),
        },
      }),
    onSuccess: () => {
      toast.success("Checklist criterion added.");
      setAddCriterionOpen(false);
      setCritCode("");
      setCritCategory("");
      setCritTitle("");
      setCritDescription("");
      setCritWeight("1");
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
      toast.error(
        err instanceof ApiError ? err.message : "Failed to delete criterion."
      );
    },
  });

  const addAssignmentMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/cycles/${effectiveCycleId}/assignments`, {
        method: "POST",
        body: { departmentId: assignDeptId, auditorId: assignAuditorId },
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

  const createTemplateMutation = useMutation({
    mutationFn: () =>
      apiRequest<ChecklistTemplate>("/api/templates", {
        method: "POST",
        body: {
          code: tplCode.trim().toUpperCase(),
          name: tplName.trim(),
          accreditationBody: tplBody.trim().toUpperCase(),
          description: tplDesc.trim(),
          items: [
            {
              code: tplFirstCode.trim().toUpperCase(),
              category: tplFirstCategory.trim(),
              title: tplFirstTitle.trim(),
              description: tplFirstDesc.trim(),
              weight: Number.parseInt(tplFirstWeight, 10) || 1,
              sortOrder: 1,
            },
          ],
        },
      }),
    onSuccess: (created) => {
      toast.success(`Template "${created.code}" created.`);
      setCreateTemplateOpen(false);
      setTplCode("");
      setTplName("");
      setTplDesc("");
      setTplFirstTitle("");
      setTplFirstDesc("");
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to create template."
      );
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/templates/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Custom template deleted.");
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to delete template."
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
    createCycleMutation.mutate();
  }

  const criteriaList = cycleDetail?.criteria ?? [];
  const assignmentsList = cycleDetail?.assignments ?? [];
  const otherCycles = cycles.filter((c) => c.id !== effectiveCycleId);

  return (
    <AppShell>
      {/* Top Integrated Bar */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-[24px] font-semibold leading-tight tracking-[-0.015em] text-[#182230]">
              Audit Cycles &amp; Accreditation Templates
            </h1>
            <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
              Manage mock audit terms, weighted HEC/NCEAC/NBEAC/PEC rubrics, carry-forward NCs, and auditor scope.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#E2DACB] p-0.5">
              <button
                type="button"
                onClick={() => setMainTab("cycles")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                  mainTab === "cycles"
                    ? "bg-[#0D213D] text-[#F4F0E6]"
                    : "text-[#4F5B6B] hover:text-[#182230]"
                )}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                Audit Cycles ({cycles.length})
              </button>
              <button
                type="button"
                onClick={() => setMainTab("templates")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                  mainTab === "templates"
                    ? "bg-[#0D213D] text-[#F4F0E6]"
                    : "text-[#4F5B6B] hover:text-[#182230]"
                )}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                Accreditation Templates ({templates.length})
              </button>
            </div>

            {isAdmin && mainTab === "cycles" && (
              <button
                type="button"
                onClick={() => setCreateCycleOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#D4A017]" />
                Create Audit Cycle
              </button>
            )}

            {isAdmin && mainTab === "templates" && (
              <button
                type="button"
                onClick={() => setCreateTemplateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#D4A017]" />
                Create Custom Template
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {mainTab === "templates" ? (
          /* ACCREDITATION TEMPLATES TAB */
          <section className="space-y-3.5">
            {templatesLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-md border border-[#CFC6B4] parchment-skeleton"
                  />
                ))}
              </div>
            ) : (
              templates.map((tpl) => {
                const isExpanded = expandedTemplates[tpl.id] ?? false;
                return (
                  <article
                    key={tpl.id}
                    className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTemplates((prev) => ({
                            ...prev,
                            [tpl.id]: !prev[tpl.id],
                          }))
                        }
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#4F5B6B]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#4F5B6B]" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F4F0E6]">
                              {tpl.code}
                            </span>
                            <span className="rounded border border-[#3E6250]/40 bg-[#DCE8E0] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#284436]">
                              {tpl.accreditationBody}
                            </span>
                            {tpl.isSystem && (
                              <span className="rounded border border-[#B8860B]/40 bg-[#EFE5C8] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#7A5907]">
                                SYSTEM STANDARD
                              </span>
                            )}
                          </div>
                          <h2 className="mt-1.5 font-serif text-[18px] font-semibold text-[#182230]">
                            {tpl.name}
                          </h2>
                          <p className="mt-0.5 text-[12px] text-[#4F5B6B]">
                            {tpl.description}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
                          {tpl.items.length} weighted criteria
                        </span>
                        {isSuperAdmin && !tpl.isSystem && (
                          <button
                            type="button"
                            disabled={deleteTemplateMutation.isPending}
                            onClick={() => deleteTemplateMutation.mutate(tpl.id)}
                            className="rounded border border-[#A63232]/35 bg-[#F0DADA]/65 p-1.5 text-[#8B2626] hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[#CFC6B4] bg-[#EFEAE0]/55 px-5 py-3">
                        <div className="divide-y divide-[#CFC6B4]">
                          {tpl.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-[12.5px]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0D213D]">
                                    {item.code}
                                  </span>
                                  <WeightBadge weight={item.weight} />
                                  <span className="font-semibold text-[#182230]">
                                    {item.title}
                                  </span>
                                </div>
                                <p className="mt-1 text-[12px] text-[#4F5B6B]">
                                  {item.description}
                                </p>
                              </div>
                              <span className="text-[11px] font-semibold text-[#7A5907]">
                                {item.category}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        ) : (
          /* AUDIT CYCLES TAB */
          <>
            <section aria-label="Audit Cycles">
              {cyclesLoading ? (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-36 rounded-md border border-[#CFC6B4] parchment-skeleton"
                    />
                  ))}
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
                                {cycle.campus?.code ?? "UNIVERSITY-WIDE"}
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
                            <span>
                              {cycle._count?.assignments ?? 0} assigned
                            </span>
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
                      Checklist Criteria ({criteriaList.length})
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
                      Auditor Assignments ({assignmentsList.length})
                    </button>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedTemplateId && templates[0]) {
                            setSelectedTemplateId(templates[0].id);
                          }
                          setCloneTemplateOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-[#B8860B]/60 bg-[#EFE5C8]/80 px-3 py-1.5 text-[12px] font-semibold text-[#7A5907] hover:bg-[#EFE5C8] cursor-pointer"
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                        Clone Template
                      </button>

                      {otherCycles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!sourceCycleId && otherCycles[0]) {
                              setSourceCycleId(otherCycles[0].id);
                            }
                            setCarryForwardOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12px] font-semibold text-[#0D213D] hover:border-[#0D213D] cursor-pointer"
                        >
                          <Forward className="h-3.5 w-3.5" />
                          Carry Forward Open NCs
                        </button>
                      )}

                      {activeTab === "criteria" && (
                        <button
                          type="button"
                          onClick={() => {
                            setCritSortOrder(String(criteriaList.length + 1));
                            setAddCriterionOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3 py-1.5 text-[12px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-[#D4A017]" />
                          Add Criterion
                        </button>
                      )}
                    </div>
                  )}
                </div>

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
                        Use &ldquo;Clone Template&rdquo; to import NCEAC/NBEAC/PEC/HEC weighted criteria in one click.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                            <th className="w-16 px-4 py-2.5">Order</th>
                            <th className="w-24 px-4 py-2.5">Code</th>
                            <th className="w-32 px-4 py-2.5">Weight</th>
                            <th className="w-40 px-4 py-2.5">Category</th>
                            <th className="px-4 py-2.5">Requirement Specification</th>
                            {isAdmin && (
                              <th className="w-24 px-4 py-2.5 text-right">
                                Action
                              </th>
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
                                <WeightBadge weight={crit.weight ?? 1} />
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
                                    className="inline-flex items-center gap-1 rounded border border-[#A63232]/35 bg-[#F0DADA]/65 px-2 py-1 text-[11px] font-semibold text-[#8B2626] hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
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
                    {isAdmin && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!assignDeptId || !assignAuditorId) {
                            toast.error("Select both a department and an auditor.");
                            return;
                          }
                          addAssignmentMutation.mutate();
                        }}
                        className="flex flex-wrap items-end gap-3 border-b border-[#CFC6B4] bg-[#E2DACB]/45 px-5 py-4"
                      >
                        <div className="min-w-[220px] flex-1">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]">
                            Campus &amp; Department
                          </label>
                          <select
                            value={assignDeptId}
                            onChange={(e) => setAssignDeptId(e.target.value)}
                            className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                          >
                            <option value="">Select department...</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.campus ? `[${d.campus.code}] ` : ""}[{d.code}]{" "}
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="min-w-[220px] flex-1">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4F5B6B]">
                            Internal Auditor (COI Protected)
                          </label>
                          <select
                            value={assignAuditorId}
                            onChange={(e) => setAssignAuditorId(e.target.value)}
                            className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                          >
                            <option value="">Select auditor...</option>
                            {auditors.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.fullName}
                                {a.department ? ` (Home: ${a.department.code})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="submit"
                          disabled={addAssignmentMutation.isPending}
                          className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-[#D4A017]" />
                          Assign Auditor
                        </button>
                      </form>
                    )}

                    {assignmentsList.length === 0 ? (
                      <div className="px-6 py-12 text-center text-[13px] text-[#4F5B6B]">
                        No auditor assignments yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                              <th className="px-4 py-2.5">Campus &amp; Department</th>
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
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {asgn.department?.campus?.code && (
                                      <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#F4F0E6]">
                                        {asgn.department.campus.code}
                                      </span>
                                    )}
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
                                      className="inline-flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1 text-[11.5px] font-semibold text-[#0D213D] hover:border-[#0D213D] hover:bg-[#0D213D] hover:text-[#F4F0E6]"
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
                                          deleteAssignmentMutation.mutate(
                                            asgn.id
                                          )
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
          </>
        )}
      </main>

      {/* Modal: Create Audit Cycle */}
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
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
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
              {isSuperAdmin && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Campus Scope
                  </label>
                  <select
                    value={cycleCampusId}
                    onChange={(e) => setCycleCampusId(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  >
                    <option value="">University-Wide (All Campuses)</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.code}] {c.name}
                      </option>
                    ))}
                  </select>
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
                  placeholder="e.g., Spring 2027 Pre-Accreditation Audit"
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
                  placeholder="e.g., Spring-2027"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230]"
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
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setCreateCycleOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCycleMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#D4A017]" />
                  Create Cycle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Clone Accreditation Template */}
      {cloneTemplateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Clone Accreditation Template
              </h2>
              <button
                type="button"
                onClick={() => setCloneTemplateOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedTemplateId) return;
                cloneTemplateMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              <p className="text-[12.5px] text-[#4F5B6B]">
                Deep-copy all weighted criteria from an accreditation standard into this audit cycle. Duplicate criterion codes are safely skipped.
              </p>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Select Template
                </label>
                <select
                  required
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230]"
                >
                  <option value="">Choose template...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.code}] {t.name} ({t.items.length} criteria)
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setCloneTemplateOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedTemplateId || cloneTemplateMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {cloneTemplateMutation.isPending
                    ? "Cloning..."
                    : "Clone Criteria"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Carry Forward Open NCs */}
      {carryForwardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Carry Forward Unresolved NCs
              </h2>
              <button
                type="button"
                onClick={() => setCarryForwardOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sourceCycleId) return;
                carryForwardMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              <p className="text-[12.5px] text-[#4F5B6B]">
                Clone all non-closed observations from a previous cycle into the selected cycle, preserving lineage via{" "}
                <span className="font-mono text-[11px]">carriedFromObservationId</span>.
              </p>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Source Audit Cycle
                </label>
                <select
                  required
                  value={sourceCycleId}
                  onChange={(e) => setSourceCycleId(e.target.value)}
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230]"
                >
                  <option value="">Choose prior cycle...</option>
                  {otherCycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.academicTerm} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setCarryForwardOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!sourceCycleId || carryForwardMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {carryForwardMutation.isPending
                    ? "Carrying Forward..."
                    : "Carry Forward NCs"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Criterion (with Weight 1..3) */}
      {addCriterionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Add Weighted Checklist Criterion
              </h2>
              <button
                type="button"
                onClick={() => setAddCriterionOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCriterionMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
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
                    placeholder="CR-07"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Weight
                  </label>
                  <select
                    value={critWeight}
                    onChange={(e) => setCritWeight(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px]"
                  >
                    <option value="1">×1 Standard</option>
                    <option value="2">×2 High</option>
                    <option value="3">×3 Critical</option>
                  </select>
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
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px]"
                  />
                </div>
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
                  placeholder="Curriculum & OBE"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px]"
                />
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
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px]"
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
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddCriterionOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addCriterionMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
                >
                  Save Criterion
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Custom Template */}
      {createTemplateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Create Custom Accreditation Template
              </h2>
              <button
                type="button"
                onClick={() => setCreateTemplateOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createTemplateMutation.mutate();
              }}
              className="space-y-3.5 p-5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Template Code
                  </label>
                  <input
                    type="text"
                    required
                    value={tplCode}
                    onChange={(e) => setTplCode(e.target.value)}
                    placeholder="PBC-2026"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 font-mono text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Accreditation Body
                  </label>
                  <input
                    type="text"
                    required
                    value={tplBody}
                    onChange={(e) => setTplBody(e.target.value)}
                    placeholder="PBC / HEC / PMDC"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 font-mono text-[12.5px]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Template Name
                </label>
                <input
                  type="text"
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Pakistan Bar Council LLB Readiness Rubric"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[13px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[13px]"
                />
              </div>

              <div className="rounded border border-[#CFC6B4] bg-[#E2DACB]/50 p-3 space-y-2.5">
                <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Initial Weighted Criterion
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={tplFirstCode}
                    onChange={(e) => setTplFirstCode(e.target.value)}
                    placeholder="CR-01"
                    className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 font-mono text-[12px]"
                  />
                  <input
                    type="text"
                    required
                    value={tplFirstCategory}
                    onChange={(e) => setTplFirstCategory(e.target.value)}
                    placeholder="Category"
                    className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 text-[12px]"
                  />
                  <select
                    value={tplFirstWeight}
                    onChange={(e) => setTplFirstWeight(e.target.value)}
                    className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 font-mono text-[12px]"
                  >
                    <option value="1">×1 Std</option>
                    <option value="2">×2 High</option>
                    <option value="3">×3 Crit</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={tplFirstTitle}
                  onChange={(e) => setTplFirstTitle(e.target.value)}
                  placeholder="Criterion title..."
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 text-[12.5px]"
                />
                <textarea
                  rows={2}
                  required
                  value={tplFirstDesc}
                  onChange={(e) => setTplFirstDesc(e.target.value)}
                  placeholder="Verification requirement..."
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 text-[12.5px]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-3">
                <button
                  type="button"
                  onClick={() => setCreateTemplateOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createTemplateMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
                >
                  Create Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
