"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Layers,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiRequest } from "@/lib/api";
import { getRoleLabel } from "@/lib/utils";
import {
  Campus,
  Department,
  ProgramLevel,
  User,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { Modal } from "@/components/ui/modal";
import { SegmentedControl } from "@/components/ui/segmented-control";

type OrgTab = "campuses" | "departments" | "staff";

const CAMPUS_TYPES = [
  "CAMPUS",
  "HEALTH_SCIENCES",
  "INSTITUTE",
  "SCHOOL",
  "CONSTITUENT_UNIT",
  "DIRECTORATE",
];

const ACCREDITATION_SUGGESTIONS = [
  "NCEAC",
  "PEC",
  "NBEAC",
  "PBC",
  "HEC",
  "PMDC",
  "PNC",
];

export default function OrganizationPage() {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;
  const isCampusAdmin = user?.role === UserRole.CAMPUS_ADMIN;
  const isOrgAdmin = isSuperAdmin || isCampusAdmin;

  const [tab, setTab] = useState<OrgTab>(
    isSuperAdmin ? "campuses" : "departments"
  );
  const effectiveTab: OrgTab =
    !isSuperAdmin && tab === "campuses" ? "departments" : tab;

  const [deptCampusFilter, setDeptCampusFilter] = useState<string>("");
  const [staffCampusFilter, setStaffCampusFilter] = useState<string>("");
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>("");
  const [expandedDeptIds, setExpandedDeptIds] = useState<
    Record<string, boolean>
  >({});

  const [addCampusOpen, setAddCampusOpen] = useState(false);
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [addProgramDept, setAddProgramDept] = useState<Department | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);

  const [campusCode, setCampusCode] = useState("");
  const [campusName, setCampusName] = useState("");
  const [campusCity, setCampusCity] = useState("");
  const [campusType, setCampusType] = useState("CAMPUS");

  const [newDeptCampusId, setNewDeptCampusId] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptFaculty, setNewDeptFaculty] = useState("");

  const [progCode, setProgCode] = useState("");
  const [progName, setProgName] = useState("");
  const [progLevel, setProgLevel] = useState<ProgramLevel>(
    ProgramLevel.UNDERGRADUATE
  );
  const [progAccreditation, setProgAccreditation] = useState("");

  const [newUserFullName, setNewUserFullName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("Password123!");
  const [newUserRole, setNewUserRole] = useState<UserRole>(UserRole.AUDITOR);
  const [newUserCampusId, setNewUserCampusId] = useState("");
  const [newUserDeptId, setNewUserDeptId] = useState("");

  const { data: campuses = [], isLoading: campusesLoading } = useQuery({
    queryKey: ["campuses"],
    queryFn: () => apiRequest<Campus[]>("/api/campuses"),
    enabled: isAuthenticated && isOrgAdmin,
  });

  const { data: departments = [], isLoading: deptsLoading } = useQuery({
    queryKey: ["departments", deptCampusFilter || "all"],
    queryFn: () =>
      apiRequest<Department[]>("/api/departments", {
        params:
          isSuperAdmin && deptCampusFilter
            ? { campusId: deptCampusFilter }
            : undefined,
      }),
    enabled: isAuthenticated && isOrgAdmin,
  });

  const targetUserCampusId = isSuperAdmin
    ? newUserCampusId
    : user?.campusId ?? "";

  const { data: modalDepartments = [] } = useQuery({
    queryKey: ["departments", "modal", targetUserCampusId],
    queryFn: () =>
      apiRequest<Department[]>("/api/departments", {
        params:
          isSuperAdmin && targetUserCampusId
            ? { campusId: targetUserCampusId }
            : undefined,
      }),
    enabled:
      isAuthenticated &&
      isOrgAdmin &&
      addUserOpen &&
      Boolean(targetUserCampusId),
  });

  const { data: staffUsers = [], isLoading: staffLoading } = useQuery({
    queryKey: ["users", staffRoleFilter || "all", staffCampusFilter || "all"],
    queryFn: () =>
      apiRequest<User[]>("/api/auth/users", {
        params: {
          role: staffRoleFilter || undefined,
          campusId:
            isSuperAdmin && staffCampusFilter ? staffCampusFilter : undefined,
        },
      }),
    enabled: isAuthenticated && isOrgAdmin,
  });

  const createCampusMutation = useMutation({
    mutationFn: () =>
      apiRequest<Campus>("/api/campuses", {
        method: "POST",
        body: {
          code: campusCode.trim().toUpperCase(),
          name: campusName.trim(),
          city: campusCity.trim(),
          type: campusType,
        },
      }),
    onSuccess: (created) => {
      toast.success(`Campus "${created.name}" (${created.code}) created.`);
      setAddCampusOpen(false);
      setCampusCode("");
      setCampusName("");
      setCampusCity("");
      setCampusType("CAMPUS");
      void queryClient.invalidateQueries({ queryKey: ["campuses"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to create campus."
      );
    },
  });

  const createDeptMutation = useMutation({
    mutationFn: () =>
      apiRequest<Department>("/api/departments", {
        method: "POST",
        body: {
          campusId: isSuperAdmin
            ? newDeptCampusId
            : user?.campusId ?? undefined,
          code: newDeptCode.trim().toUpperCase(),
          name: newDeptName.trim(),
          faculty: newDeptFaculty.trim(),
        },
      }),
    onSuccess: (created) => {
      toast.success(`Department "${created.name}" created.`);
      setAddDeptOpen(false);
      setNewDeptCode("");
      setNewDeptName("");
      setNewDeptFaculty("");
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["campuses"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to create department."
      );
    },
  });

  const createProgramMutation = useMutation({
    mutationFn: () => {
      if (!addProgramDept) throw new Error("No department selected");
      return apiRequest(`/api/departments/${addProgramDept.id}/programs`, {
        method: "POST",
        body: {
          code: progCode.trim().toUpperCase(),
          name: progName.trim(),
          level: progLevel,
          accreditationBody: progAccreditation.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success("Degree program added.");
      setAddProgramDept(null);
      setProgCode("");
      setProgName("");
      setProgLevel(ProgramLevel.UNDERGRADUATE);
      setProgAccreditation("");
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to add degree program."
      );
    },
  });

  const deleteProgramMutation = useMutation({
    mutationFn: ({
      departmentId,
      programId,
    }: {
      departmentId: string;
      programId: string;
    }) =>
      apiRequest(`/api/departments/${departmentId}/programs/${programId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Degree program removed.");
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(
          err.message ||
            "Cannot delete program because audit evidences or observations reference it."
        );
      } else {
        toast.error(
          err instanceof ApiError ? err.message : "Failed to delete program."
        );
      }
    },
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      apiRequest<User>("/api/auth/users", {
        method: "POST",
        body: {
          fullName: newUserFullName.trim(),
          email: newUserEmail.trim().toLowerCase(),
          password: newUserPassword,
          role: newUserRole,
          campusId: targetUserCampusId || undefined,
          departmentId:
            newUserRole === UserRole.DEPT_FOCAL_PERSON
              ? newUserDeptId || undefined
              : undefined,
        },
      }),
    onSuccess: (created) => {
      toast.success(`Account created for ${created.fullName}.`);
      setAddUserOpen(false);
      setNewUserFullName("");
      setNewUserEmail("");
      setNewUserPassword("Password123!");
      setNewUserRole(UserRole.AUDITOR);
      setNewUserDeptId("");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["campuses"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to create account."
      );
    },
  });

  const creatableRoles = useMemo(
    () =>
      isSuperAdmin
        ? [
            UserRole.CAMPUS_ADMIN,
            UserRole.AUDITOR,
            UserRole.DEPT_FOCAL_PERSON,
          ]
        : [UserRole.AUDITOR, UserRole.DEPT_FOCAL_PERSON],
    [isSuperAdmin]
  );

  function toggleDeptExpand(id: string) {
    setExpandedDeptIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const tabOptions = [
    ...(isSuperAdmin
      ? [
          {
            value: "campuses" as OrgTab,
            label: "Campuses",
            count: campuses.length,
            icon: <Building2 className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    {
      value: "departments" as OrgTab,
      label: "Departments & Degrees",
      count: departments.length,
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      value: "staff" as OrgTab,
      label: "Staff & Roles",
      count: staffUsers.length,
      icon: <Users className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <AppShell>
      {/* Top Integrated Header */}
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-[-0.015em] text-[var(--ink-primary)]">
              Institutional Organization &amp; Governance
            </h1>
            <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">
              {isSuperAdmin
                ? "Bahria University Head Office — Manage all campuses, departments, accredited degree programs, and QA staff."
                : `${
                    user?.campus?.name ?? "Campus"
                  } — Manage academic departments, degree programs, auditors, and focal persons.`}
            </p>
          </div>

          {isOrgAdmin && (
            <SegmentedControl<OrgTab>
              options={tabOptions}
              value={effectiveTab}
              onChange={setTab}
            />
          )}
        </div>
      </header>

      <main className="flex-1 px-5 py-5 lg:px-6 lg:py-6">
        {!isOrgAdmin ? (
          <GlassCard padded className="py-14 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-[var(--status-warn)]" />
            <h2 className="mt-3 font-serif text-[19px] font-semibold text-[var(--ink-primary)]">
              Restricted to Quality Directorate Administrators
            </h2>
            <p className="mx-auto mt-1 max-w-md text-[12.5px] text-[var(--ink-secondary)]">
              Only Super Admins (BU Head Office) and Campus QA Admins can manage
              campuses, departments, degree programs, and staff accounts.
            </p>
          </GlassCard>
        ) : effectiveTab === "campuses" && isSuperAdmin ? (
          <section className="space-y-4 animate-glass-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[19px] font-semibold text-[var(--ink-primary)]">
                  Campuses &amp; Constituent Units
                </h2>
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  All Bahria University campuses, health science units,
                  institutes, and schools across Pakistan.
                </p>
              </div>
              <Button variant="primary" onClick={() => setAddCampusOpen(true)}>
                <Plus className="h-4 w-4 text-[#E2AE36]" />
                Add Campus / Branch
              </Button>
            </div>

            {campusesLoading ? (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {campuses.map((c) => (
                  <GlassCard
                    key={c.id}
                    padded
                    className="flex flex-col justify-between transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--brand-sky)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[var(--brand-navy)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#FAF6EE]">
                          {c.code}
                        </span>
                        <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand-gold)]">
                          {c.type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <h3 className="mt-2.5 font-serif text-[17px] font-semibold leading-snug text-[var(--ink-primary)]">
                        {c.name}
                      </h3>
                      <div className="mt-1 flex items-center gap-1 text-[12px] text-[var(--ink-secondary)]">
                        <MapPin className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        {c.city}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[var(--border-glass)] pt-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                      <span>{c._count?.departments ?? 0} departments</span>
                      <span>{c._count?.users ?? 0} staff users</span>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </section>
        ) : effectiveTab === "departments" ? (
          <section className="space-y-4 animate-glass-enter">
            <GlassCard className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                {isSuperAdmin ? (
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="org-dept-campus"
                      className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]"
                    >
                      Campus
                    </label>
                    <select
                      id="org-dept-campus"
                      value={deptCampusFilter}
                      onChange={(e) => setDeptCampusFilter(e.target.value)}
                      className="tactile-input min-w-[220px] px-3 py-1.5 text-[12.5px] font-medium"
                    >
                      <option value="">All Campuses</option>
                      {campuses.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.code}] {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--status-ok)]">
                    SCOPE: {user?.campus?.code} · {user?.campus?.name}
                  </span>
                )}
              </div>

              <Button
                variant="primary"
                onClick={() => {
                  if (isSuperAdmin && !newDeptCampusId && campuses[0]) {
                    setNewDeptCampusId(deptCampusFilter || campuses[0].id);
                  }
                  setAddDeptOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5 text-[#E2AE36]" />
                Add Department
              </Button>
            </GlassCard>

            {deptsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-2xl border border-[var(--border-glass)] skeleton-parchment"
                  />
                ))}
              </div>
            ) : departments.length === 0 ? (
              <GlassCard padded className="py-12 text-center">
                <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  No departments configured for this scope
                </p>
                <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                  Add your first academic department to register accredited
                  degree programs.
                </p>
              </GlassCard>
            ) : (
              <div className="space-y-3">
                {departments.map((dept) => {
                  const isExpanded = expandedDeptIds[dept.id] ?? true;
                  const programs = dept.programs ?? [];

                  return (
                    <GlassCard key={dept.id} className="overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <button
                          type="button"
                          onClick={() => toggleDeptExpand(dept.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {dept.campus && (
                                <span className="rounded-full bg-[var(--brand-navy)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FAF6EE]">
                                  {dept.campus.code}
                                </span>
                              )}
                              <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                                {dept.code}
                              </span>
                              <span className="font-serif text-[17px] font-semibold text-[var(--ink-primary)]">
                                {dept.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
                              {dept.faculty} ·{" "}
                              <span className="font-mono text-[11px] tabular-nums">
                                {programs.length} degree program
                                {programs.length === 1 ? "" : "s"}
                              </span>
                            </div>
                          </div>
                        </button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setAddProgramDept(dept)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Degree Program
                        </Button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[var(--border-glass)] bg-[var(--glass-recessed)]/55 px-5 py-4">
                          {programs.length === 0 ? (
                            <p className="text-[12px] text-[var(--ink-secondary)]">
                              No degree programs added yet.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                              {programs.map((prog) => (
                                <div
                                  key={prog.id}
                                  className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] p-3.5 shadow-[var(--shadow-card)]"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
                                      <span className="font-mono text-[12px] font-semibold text-[var(--ink-primary)]">
                                        {prog.code}
                                      </span>
                                      {prog.accreditationBody && (
                                        <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--status-ok)]">
                                          {prog.accreditationBody}
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 text-[12.5px] font-medium text-[var(--ink-primary)]">
                                      {prog.name}
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-[var(--ink-muted)]">
                                      {prog.level}
                                    </div>
                                  </div>

                                  <Button
                                    variant="danger-outline"
                                    size="xs"
                                    disabled={deleteProgramMutation.isPending}
                                    onClick={() =>
                                      deleteProgramMutation.mutate({
                                        departmentId: dept.id,
                                        programId: prog.id,
                                      })
                                    }
                                    title="Delete degree program"
                                    className="px-2"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </GlassCard>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4 animate-glass-enter">
            <GlassCard className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                    Role
                  </label>
                  <select
                    value={staffRoleFilter}
                    onChange={(e) => setStaffRoleFilter(e.target.value)}
                    className="tactile-input px-2.5 py-1.5 text-[12.5px]"
                  >
                    <option value="">All Roles</option>
                    <option value={UserRole.SUPER_ADMIN}>Super Admin</option>
                    <option value={UserRole.CAMPUS_ADMIN}>Campus Admin</option>
                    <option value={UserRole.AUDITOR}>Auditor</option>
                    <option value={UserRole.DEPT_FOCAL_PERSON}>
                      Dept. Focal Person
                    </option>
                  </select>
                </div>

                {isSuperAdmin && (
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      Campus
                    </label>
                    <select
                      value={staffCampusFilter}
                      onChange={(e) => setStaffCampusFilter(e.target.value)}
                      className="tactile-input min-w-[200px] px-2.5 py-1.5 text-[12.5px]"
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
              </div>

              <Button
                variant="primary"
                onClick={() => {
                  if (isSuperAdmin && !newUserCampusId && campuses[0]) {
                    setNewUserCampusId(campuses[0].id);
                  }
                  setAddUserOpen(true);
                }}
              >
                <UserPlus className="h-3.5 w-3.5 text-[#E2AE36]" />
                Create Account
              </Button>
            </GlassCard>

            <GlassCard className="overflow-hidden">
              {staffLoading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-xl border border-[var(--border-glass)] skeleton-parchment"
                    />
                  ))}
                </div>
              ) : staffUsers.length === 0 ? (
                <div className="px-6 py-12 text-center text-[13px] text-[var(--ink-secondary)]">
                  No staff accounts match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                        <th className="px-4 py-3">Name &amp; Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Campus</th>
                        <th className="px-4 py-3">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-glass)] text-[12.5px]">
                      {staffUsers.map((u) => (
                        <tr
                          key={u.id}
                          className="transition-colors hover:bg-[var(--glass-hover)]"
                        >
                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-[var(--ink-primary)]">
                              {u.fullName}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--ink-secondary)]">
                              {u.email}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-gold)]">
                              {getRoleLabel(u.role)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-[11.5px] text-[var(--ink-primary)]">
                            {u.campus
                              ? `${u.campus.code} · ${u.campus.name}`
                              : "BU Head Office"}
                          </td>
                          <td className="px-4 py-3.5">
                            {u.department ? (
                              <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]">
                                {u.department.code} · {u.department.name}
                              </span>
                            ) : (
                              <span className="text-[var(--ink-muted)]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>
          </section>
        )}
      </main>

      {/* Modal 1: Add Campus */}
      <Modal
        open={addCampusOpen}
        onClose={() => setAddCampusOpen(false)}
        title="Add Campus / Constituent Unit"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCampusMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Campus Code
              </label>
              <input
                type="text"
                required
                value={campusCode}
                onChange={(e) => setCampusCode(e.target.value)}
                placeholder="e.g., QTA"
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Unit Type
              </label>
              <select
                value={campusType}
                onChange={(e) => setCampusType(e.target.value)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                {CAMPUS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Campus / Unit Name
            </label>
            <input
              type="text"
              required
              value={campusName}
              onChange={(e) => setCampusName(e.target.value)}
              placeholder="e.g., Quetta Constituent Campus"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              City
            </label>
            <input
              type="text"
              required
              value={campusCity}
              onChange={(e) => setCampusCity(e.target.value)}
              placeholder="e.g., Quetta"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button variant="secondary" onClick={() => setAddCampusOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createCampusMutation.isPending}
            >
              Create Campus
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Add Department */}
      <Modal
        open={addDeptOpen}
        onClose={() => setAddDeptOpen(false)}
        title="Add Academic Department"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createDeptMutation.mutate();
          }}
          className="space-y-4"
        >
          {isSuperAdmin && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Target Campus
              </label>
              <select
                required
                value={newDeptCampusId}
                onChange={(e) => setNewDeptCampusId(e.target.value)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                <option value="">Select campus...</option>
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
              Department Code
            </label>
            <input
              type="text"
              required
              value={newDeptCode}
              onChange={(e) => setNewDeptCode(e.target.value)}
              placeholder="e.g., AI, LAW, BBA"
              className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Department Name
            </label>
            <input
              type="text"
              required
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="e.g., Department of Artificial Intelligence"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Faculty / School
            </label>
            <input
              type="text"
              required
              value={newDeptFaculty}
              onChange={(e) => setNewDeptFaculty(e.target.value)}
              placeholder="e.g., School of Engineering & Applied Sciences"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button variant="secondary" onClick={() => setAddDeptOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createDeptMutation.isPending}
            >
              Create Department
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Add Degree Program */}
      <Modal
        open={Boolean(addProgramDept)}
        onClose={() => setAddProgramDept(null)}
        title="Add Degree Program"
        subtitle={
          addProgramDept
            ? `${addProgramDept.code} · ${addProgramDept.name}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createProgramMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Program Code
              </label>
              <input
                type="text"
                required
                value={progCode}
                onChange={(e) => setProgCode(e.target.value)}
                placeholder="e.g., BS-DS"
                className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Level
              </label>
              <select
                value={progLevel}
                onChange={(e) => setProgLevel(e.target.value as ProgramLevel)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                {Object.values(ProgramLevel).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Degree Title
            </label>
            <input
              type="text"
              required
              value={progName}
              onChange={(e) => setProgName(e.target.value)}
              placeholder="e.g., BS Data Science"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Accreditation Body (Optional)
            </label>
            <input
              type="text"
              list="accreditation-bodies"
              value={progAccreditation}
              onChange={(e) => setProgAccreditation(e.target.value)}
              placeholder="e.g., NCEAC, PEC, NBEAC, PBC, HEC"
              className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
            />
            <datalist id="accreditation-bodies">
              {ACCREDITATION_SUGGESTIONS.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setAddProgramDept(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createProgramMutation.isPending}
            >
              Add Program
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: Create Staff Account */}
      <Modal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        title="Create Staff Account"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createUserMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Full Name
            </label>
            <input
              type="text"
              required
              value={newUserFullName}
              onChange={(e) => setNewUserFullName(e.target.value)}
              placeholder="e.g., Dr. Tariq Mehmood"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Email
              </label>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="user@bu-qa.edu.pk"
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Initial Password
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="tactile-input w-full px-3 py-2 font-mono text-[12px]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Role
            </label>
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="tactile-input w-full px-3 py-2 text-[12.5px]"
            >
              {creatableRoles.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(r)}
                </option>
              ))}
            </select>
          </div>

          {isSuperAdmin && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Assigned Campus
              </label>
              <select
                required
                value={newUserCampusId}
                onChange={(e) => {
                  setNewUserCampusId(e.target.value);
                  setNewUserDeptId("");
                }}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                <option value="">Select campus...</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.code}] {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {newUserRole === UserRole.DEPT_FOCAL_PERSON && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Assigned Department
              </label>
              <select
                required
                value={newUserDeptId}
                onChange={(e) => setNewUserDeptId(e.target.value)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                <option value="">Select department...</option>
                {modalDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.code}] {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button variant="secondary" onClick={() => setAddUserOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={createUserMutation.isPending}
            >
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
