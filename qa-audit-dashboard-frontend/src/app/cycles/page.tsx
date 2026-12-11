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
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { Modal } from "@/components/ui/modal";
import { SegmentedControl } from "@/components/ui/segmented-control";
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

  const [createCycleOpen, setCreateCycleOpen] = useState(false);
  const [addCriterionOpen, setAddCriterionOpen] = useState(false);
  const [cloneTemplateOpen, setCloneTemplateOpen] = useState(false);
  const [carryForwardOpen, setCarryForwardOpen] = useState(false);
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false);

  const [cycleTitle, setCycleTitle] = useState("");
  const [academicTerm, setAcademicTerm] = useState("");
  const [cycleCampusId, setCycleCampusId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [cycleFormError, setCycleFormError] = useState<string | null>(null);

  const [critCode, setCritCode] = useState("");
  const [critCategory, setCritCategory] = useState("");
  const [critTitle, setCritTitle] = useState("");
  const [critDescription, setCritDescription] = useState("");
  const [critWeight, setCritWeight] = useState("1");
  const [critSortOrder, setCritSortOrder] = useState("1");

  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [sourceCycleId, setSourceCycleId] = useState("");

  const [tplCode, setTplCode] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplBody, setTplBody] = useState("HEC");
  const [tplDesc, setTplDesc] = useState("");
  const [tplFirstCode, setTplFirstCode] = useState("CR-01");
  const [tplFirstCategory, setTplFirstCategory] = useState("Curriculum");
  const [tplFirstTitle, setTplFirstTitle] = useState("");
  const [tplFirstDesc, setTplFirstDesc] = useState("");
  const [tplFirstWeight, setTplFirstWeight] = useState("2");

  const [assignDeptId, setAssignDeptId] = useState("");
  const [assignAuditorId, setAssignAuditorId] = useState("");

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
        }${
          res.skippedCount > 0 ? ` (${res.skippedCount} already present)` : ""
        }.`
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
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
              Audit Cycles &amp; Accreditation Templates
            </h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
              Manage mock audit terms, weighted HEC/NCEAC/NBEAC/PEC rubrics,
              carry-forward NCs, and auditor scope.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<"cycles" | "templates">
              value={mainTab}
              onChange={setMainTab}
              options={[
                {
                  value: "cycles",
                  label: "Audit Cycles",
                  count: cycles.length,
                  icon: <CalendarRange className="h-3.5 w-3.5" />,
                },
                {
                  value: "templates",
                  label: "Templates",
                  count: templates.length,
                  icon: <BookOpenCheck className="h-3.5 w-3.5" />,
                },
              ]}
            />

            {isAdmin && mainTab === "cycles" && (
              <Button variant="primary" onClick={() => setCreateCycleOpen(true)}>
                <Plus className="h-4 w-4 text-[#E2AE36]" />
                Create Audit Cycle
              </Button>
            )}

            {isAdmin && mainTab === "templates" && (
              <Button
                variant="primary"
                onClick={() => setCreateTemplateOpen(true)}
              >
                <Plus className="h-4 w-4 text-[#E2AE36]" />
                Create Custom Template
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {mainTab === "templates" ? (
          <section className="space-y-3.5 animate-glass-enter">
            {templatesLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
                  />
                ))}
              </div>
            ) : (
              templates.map((tpl) => {
                const isExpanded = expandedTemplates[tpl.id] ?? false;
                return (
                  <GlassCard key={tpl.id} className="overflow-hidden">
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
                          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[var(--brand-navy)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#FAF6EE]">
                              {tpl.code}
                            </span>
                            <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--status-ok)]">
                              {tpl.accreditationBody}
                            </span>
                            {tpl.isSystem && (
                              <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--brand-gold)]">
                                SYSTEM STANDARD
                              </span>
                            )}
                          </div>
                          <h2 className="mt-1.5 font-serif text-[18px] font-semibold text-[var(--ink-primary)]">
                            {tpl.name}
                          </h2>
                          <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
                            {tpl.description}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                          {tpl.items.length} weighted criteria
                        </span>
                        {isSuperAdmin && !tpl.isSystem && (
                          <Button
                            variant="danger-outline"
                            size="xs"
                            disabled={deleteTemplateMutation.isPending}
                            onClick={() => deleteTemplateMutation.mutate(tpl.id)}
                            className="px-2"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[var(--border-glass)] bg-[var(--glass-recessed)]/55 px-5 py-3">
                        <div className="divide-y divide-[var(--border-glass)]">
                          {tpl.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-start justify-between gap-2 py-3 text-[12.5px]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                                    {item.code}
                                  </span>
                                  <WeightBadge weight={item.weight} />
                                  <span className="font-semibold text-[var(--ink-primary)]">
                                    {item.title}
                                  </span>
                                </div>
                                <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                                  {item.description}
                                </p>
                              </div>
                              <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_35%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-gold)]">
                                {item.category}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </GlassCard>
                );
              })
            )}
          </section>
        ) : (
          <>
            <section aria-label="Audit Cycles" className="animate-glass-enter">
              {cyclesLoading ? (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-36 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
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
                          "glass-surface flex flex-col justify-between rounded-2xl p-5 text-left transition-all duration-150 cursor-pointer hover:-translate-y-0.5",
                          isSelected
                            ? "border-[var(--brand-sky)] ring-1 ring-[var(--brand-sky)]/30"
                            : "hover:border-[var(--border-glass-strong)]"
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-secondary)]">
                                {cycle.academicTerm}
                              </span>
                              <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--ink-primary)]">
                                {cycle.campus?.code ?? "UNIVERSITY-WIDE"}
                              </span>
                            </div>
                            <CycleStatusBadge status={cycle.status} />
                          </div>
                          <h2 className="mt-2 font-serif text-[17.5px] font-semibold leading-snug text-[var(--ink-primary)]">
                            {cycle.title}
                          </h2>
                          <div className="mt-1.5 font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                            {formatShortDate(cycle.startDate)} –{" "}
                            {formatFullDate(cycle.endDate)}
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-glass)] pt-3">
                          <div className="flex items-center gap-2.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                            <span>{cycle._count?.criteria ?? 0} criteria</span>
                            <span>·</span>
                            <span>
                              {cycle._count?.assignments ?? 0} assigned
                            </span>
                          </div>

                          {isAdmin && transition && (
                            <Button
                              variant="secondary"
                              size="xs"
                              disabled={transitionStatusMutation.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                transitionStatusMutation.mutate({
                                  id: cycle.id,
                                  status: transition.next,
                                });
                              }}
                            >
                              {transition.label}
                            </Button>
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
              <GlassCard className="overflow-hidden animate-glass-enter">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3.5">
                  <SegmentedControl<"criteria" | "assignments">
                    size="sm"
                    value={activeTab}
                    onChange={setActiveTab}
                    options={[
                      {
                        value: "criteria",
                        label: "Checklist Criteria",
                        count: criteriaList.length,
                        icon: <ClipboardList className="h-3.5 w-3.5" />,
                      },
                      {
                        value: "assignments",
                        label: "Auditor Assignments",
                        count: assignmentsList.length,
                        icon: <Users className="h-3.5 w-3.5" />,
                      },
                    ]}
                  />

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="gold"
                        size="sm"
                        onClick={() => {
                          if (!selectedTemplateId && templates[0]) {
                            setSelectedTemplateId(templates[0].id);
                          }
                          setCloneTemplateOpen(true);
                        }}
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                        Clone Template
                      </Button>

                      {otherCycles.length > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            if (!sourceCycleId && otherCycles[0]) {
                              setSourceCycleId(otherCycles[0].id);
                            }
                            setCarryForwardOpen(true);
                          }}
                        >
                          <Forward className="h-3.5 w-3.5" />
                          Carry Forward Open NCs
                        </Button>
                      )}

                      {activeTab === "criteria" && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setCritSortOrder(String(criteriaList.length + 1));
                            setAddCriterionOpen(true);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5 text-[#E2AE36]" />
                          Add Criterion
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {detailLoading ? (
                  <div className="space-y-3 p-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-12 rounded-xl border border-[var(--border-glass)] skeleton-parchment"
                      />
                    ))}
                  </div>
                ) : activeTab === "criteria" ? (
                  criteriaList.length === 0 ? (
                    <div className="px-6 py-12 text-center">
                      <p className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                        No checklist criteria in this cycle
                      </p>
                      <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                        Use &ldquo;Clone Template&rdquo; to import
                        NCEAC/NBEAC/PEC/HEC weighted criteria in one click.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[760px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)]/70 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                            <th className="w-16 px-4 py-3">Order</th>
                            <th className="w-24 px-4 py-3">Code</th>
                            <th className="w-32 px-4 py-3">Weight</th>
                            <th className="w-40 px-4 py-3">Category</th>
                            <th className="px-4 py-3">
                              Requirement Specification
                            </th>
                            {isAdmin && (
                              <th className="w-24 px-4 py-3 text-right">
                                Action
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-glass)] text-[12.5px]">
                          {criteriaList.map((crit) => (
                            <tr
                              key={crit.id}
                              className="transition-colors hover:bg-[var(--glass-hover)]"
                            >
                              <td className="px-4 py-3.5 align-top font-mono text-[12px] text-[var(--ink-secondary)] tabular-nums">
                                {String(crit.sortOrder).padStart(2, "0")}
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                                  {crit.code}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <WeightBadge weight={crit.weight ?? 1} />
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_35%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-gold)]">
                                  {crit.category}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <div className="font-semibold text-[var(--ink-primary)]">
                                  {crit.title}
                                </div>
                                <p className="mt-1 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                                  {crit.description}
                                </p>
                              </td>
                              {isAdmin && (
                                <td className="px-4 py-3.5 text-right align-top">
                                  <Button
                                    variant="danger-outline"
                                    size="xs"
                                    disabled={deleteCriterionMutation.isPending}
                                    onClick={() =>
                                      deleteCriterionMutation.mutate(crit.id)
                                    }
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </Button>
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
                            toast.error(
                              "Select both a department and an auditor."
                            );
                            return;
                          }
                          addAssignmentMutation.mutate();
                        }}
                        className="flex flex-wrap items-end gap-3 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)]/55 px-5 py-4"
                      >
                        <div className="min-w-[220px] flex-1">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-secondary)]">
                            Campus &amp; Department
                          </label>
                          <select
                            value={assignDeptId}
                            onChange={(e) => setAssignDeptId(e.target.value)}
                            className="tactile-input w-full px-3 py-2 text-[12.5px]"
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
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-secondary)]">
                            Internal Auditor (COI Protected)
                          </label>
                          <select
                            value={assignAuditorId}
                            onChange={(e) => setAssignAuditorId(e.target.value)}
                            className="tactile-input w-full px-3 py-2 text-[12.5px]"
                          >
                            <option value="">Select auditor...</option>
                            {auditors.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.fullName}
                                {a.department
                                  ? ` (Home: ${a.department.code})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          loading={addAssignmentMutation.isPending}
                        >
                          <UserPlus className="h-3.5 w-3.5 text-[#E2AE36]" />
                          Assign Auditor
                        </Button>
                      </form>
                    )}

                    {assignmentsList.length === 0 ? (
                      <div className="px-6 py-12 text-center text-[13px] text-[var(--ink-secondary)]">
                        No auditor assignments yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)]/70 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                              <th className="px-4 py-3">
                                Campus &amp; Department
                              </th>
                              <th className="px-4 py-3">Assigned Auditor</th>
                              <th className="px-4 py-3">Assigned Date</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-glass)] text-[12.5px]">
                            {assignmentsList.map((asgn) => (
                              <tr
                                key={asgn.id}
                                className="transition-colors hover:bg-[var(--glass-hover)]"
                              >
                                <td className="px-4 py-3.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {asgn.department?.campus?.code && (
                                      <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                                        {asgn.department.campus.code}
                                      </span>
                                    )}
                                    <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                                      {asgn.department?.code ?? "DEPT"}
                                    </span>
                                    <span className="font-semibold text-[var(--ink-primary)]">
                                      {asgn.department?.name ??
                                        asgn.departmentId}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="font-semibold text-[var(--ink-primary)]">
                                    {asgn.auditor?.fullName ?? asgn.auditorId}
                                  </div>
                                  <div className="font-mono text-[11px] text-[var(--ink-secondary)]">
                                    {asgn.auditor?.email}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                                  {formatFullDate(asgn.assignedAt)}
                                </td>
                                <td className="px-4 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    <Link
                                      href={`/audit/${effectiveCycleId}/${asgn.departmentId}`}
                                    >
                                      <Button variant="secondary" size="xs">
                                        Open Audit
                                        <ArrowRight className="h-3 w-3" />
                                      </Button>
                                    </Link>
                                    {isAdmin && (
                                      <Button
                                        variant="danger-outline"
                                        size="xs"
                                        disabled={
                                          deleteAssignmentMutation.isPending
                                        }
                                        onClick={() =>
                                          deleteAssignmentMutation.mutate(
                                            asgn.id
                                          )
                                        }
                                        className="px-2"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </Button>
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
              </GlassCard>
            )}
          </>
        )}
      </main>

      {/* Modal: Create Audit Cycle */}
      <Modal
        open={createCycleOpen}
        onClose={() => setCreateCycleOpen(false)}
        title="Create Audit Cycle"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCycleSubmit} className="space-y-4">
          {cycleFormError && (
            <div className="rounded-xl border border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] px-3 py-2 text-[12px] text-[var(--status-danger)]">
              {cycleFormError}
            </div>
          )}
          {isSuperAdmin && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Campus Scope
              </label>
              <select
                value={cycleCampusId}
                onChange={(e) => setCycleCampusId(e.target.value)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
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
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Cycle Title
            </label>
            <input
              type="text"
              required
              value={cycleTitle}
              onChange={(e) => setCycleTitle(e.target.value)}
              placeholder="e.g., Spring 2027 Pre-Accreditation Audit"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Academic Term
            </label>
            <input
              type="text"
              required
              value={academicTerm}
              onChange={(e) => setAcademicTerm(e.target.value)}
              placeholder="e.g., Spring-2027"
              className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                End Date
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setCreateCycleOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createCycleMutation.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[#E2AE36]" />
              Create Cycle
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Clone Accreditation Template */}
      <Modal
        open={cloneTemplateOpen}
        onClose={() => setCloneTemplateOpen(false)}
        title="Clone Accreditation Template"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedTemplateId) return;
            cloneTemplateMutation.mutate();
          }}
          className="space-y-4"
        >
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            Deep-copy all weighted criteria from an accreditation standard into
            this audit cycle. Duplicate criterion codes are safely skipped.
          </p>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Select Template
            </label>
            <select
              required
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-[12.5px]"
            >
              <option value="">Choose template...</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.code}] {t.name} ({t.items.length} criteria)
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setCloneTemplateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!selectedTemplateId}
              loading={cloneTemplateMutation.isPending}
            >
              Clone Criteria
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Carry Forward Open NCs */}
      <Modal
        open={carryForwardOpen}
        onClose={() => setCarryForwardOpen(false)}
        title="Carry Forward Unresolved NCs"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!sourceCycleId) return;
            carryForwardMutation.mutate();
          }}
          className="space-y-4"
        >
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            Clone all non-closed observations from a previous cycle into the
            selected cycle, preserving lineage via{" "}
            <span className="font-mono text-[11px]">
              carriedFromObservationId
            </span>
            .
          </p>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Source Audit Cycle
            </label>
            <select
              required
              value={sourceCycleId}
              onChange={(e) => setSourceCycleId(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-[12.5px]"
            >
              <option value="">Choose prior cycle...</option>
              {otherCycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.academicTerm} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setCarryForwardOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!sourceCycleId}
              loading={carryForwardMutation.isPending}
            >
              Carry Forward NCs
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Criterion */}
      <Modal
        open={addCriterionOpen}
        onClose={() => setAddCriterionOpen(false)}
        title="Add Weighted Checklist Criterion"
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addCriterionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Code
              </label>
              <input
                type="text"
                required
                value={critCode}
                onChange={(e) => setCritCode(e.target.value)}
                placeholder="CR-07"
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Weight
              </label>
              <select
                value={critWeight}
                onChange={(e) => setCritWeight(e.target.value)}
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              >
                <option value="1">×1 Standard</option>
                <option value="2">×2 High</option>
                <option value="3">×3 Critical</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Sort Order
              </label>
              <input
                type="number"
                min={0}
                required
                value={critSortOrder}
                onChange={(e) => setCritSortOrder(e.target.value)}
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Category
            </label>
            <input
              type="text"
              required
              value={critCategory}
              onChange={(e) => setCritCategory(e.target.value)}
              placeholder="Curriculum & OBE"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Criterion Title
            </label>
            <input
              type="text"
              required
              value={critTitle}
              onChange={(e) => setCritTitle(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Verification Requirement
            </label>
            <textarea
              rows={3}
              required
              value={critDescription}
              onChange={(e) => setCritDescription(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setAddCriterionOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={addCriterionMutation.isPending}
            >
              Save Criterion
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create Custom Template */}
      <Modal
        open={createTemplateOpen}
        onClose={() => setCreateTemplateOpen(false)}
        title="Create Custom Accreditation Template"
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTemplateMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Template Code
              </label>
              <input
                type="text"
                required
                value={tplCode}
                onChange={(e) => setTplCode(e.target.value)}
                placeholder="PBC-2026"
                className="tactile-input w-full px-3 py-1.5 font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Accreditation Body
              </label>
              <input
                type="text"
                required
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                placeholder="PBC / HEC / PMDC"
                className="tactile-input w-full px-3 py-1.5 font-mono text-[12.5px]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Template Name
            </label>
            <input
              type="text"
              required
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Pakistan Bar Council LLB Readiness Rubric"
              className="tactile-input w-full px-3 py-1.5 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Description
            </label>
            <input
              type="text"
              required
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              className="tactile-input w-full px-3 py-1.5 text-[13px]"
            />
          </div>

          <div className="glass-recessed space-y-2.5 rounded-xl p-3.5">
            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
              Initial Weighted Criterion
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={tplFirstCode}
                onChange={(e) => setTplFirstCode(e.target.value)}
                placeholder="CR-01"
                className="tactile-input px-2.5 py-1.5 font-mono text-[12px]"
              />
              <input
                type="text"
                required
                value={tplFirstCategory}
                onChange={(e) => setTplFirstCategory(e.target.value)}
                placeholder="Category"
                className="tactile-input px-2.5 py-1.5 text-[12px]"
              />
              <select
                value={tplFirstWeight}
                onChange={(e) => setTplFirstWeight(e.target.value)}
                className="tactile-input px-2.5 py-1.5 font-mono text-[12px]"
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
              className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
            />
            <textarea
              rows={2}
              required
              value={tplFirstDesc}
              onChange={(e) => setTplFirstDesc(e.target.value)}
              placeholder="Verification requirement..."
              className="tactile-input w-full px-2.5 py-1.5 text-[12.5px]"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-3">
            <Button
              variant="secondary"
              onClick={() => setCreateTemplateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createTemplateMutation.isPending}
            >
              Create Template
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
