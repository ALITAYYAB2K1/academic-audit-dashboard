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
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiRequest } from "@/lib/api";
import { cn, getRoleLabel } from "@/lib/utils";
import {
  Campus,
  Department,
  ProgramLevel,
  User,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";

type OrgTab = "campuses" | "departments" | "staff";

const CAMPUS_TYPES = [
  "CAMPUS",
  "HEALTH_SCIENCES",
  "INSTITUTE",
  "SCHOOL",
  "CONSTITUENT_UNIT",
  "DIRECTORATE",
];

const ACCREDITATION_SUGGESTIONS = ["NCEAC", "PEC", "NBEAC", "PBC", "HEC", "PMDC", "PNC"];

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

  // Filters
  const [deptCampusFilter, setDeptCampusFilter] = useState<string>("");
  const [staffCampusFilter, setStaffCampusFilter] = useState<string>("");
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>("");
  const [expandedDeptIds, setExpandedDeptIds] = useState<Record<string, boolean>>({});

  // Modals
  const [addCampusOpen, setAddCampusOpen] = useState(false);
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [addProgramDept, setAddProgramDept] = useState<Department | null>(null);
  const [addUserOpen, setAddUserOpen] = useState(false);

  // Add Campus Form
  const [campusCode, setCampusCode] = useState("");
  const [campusName, setCampusName] = useState("");
  const [campusCity, setCampusCity] = useState("");
  const [campusType, setCampusType] = useState("CAMPUS");

  // Add Department Form
  const [newDeptCampusId, setNewDeptCampusId] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptFaculty, setNewDeptFaculty] = useState("");

  // Add Program Form
  const [progCode, setProgCode] = useState("");
  const [progName, setProgName] = useState("");
  const [progLevel, setProgLevel] = useState<ProgramLevel>(
    ProgramLevel.UNDERGRADUATE
  );
  const [progAccreditation, setProgAccreditation] = useState("");

  // Add User Form
  const [newUserFullName, setNewUserFullName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("Password123!");
  const [newUserRole, setNewUserRole] = useState<UserRole>(UserRole.AUDITOR);
  const [newUserCampusId, setNewUserCampusId] = useState("");
  const [newUserDeptId, setNewUserDeptId] = useState("");

  // Queries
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

  // Departments for user creation modal (scoped to selected campus)
  const targetUserCampusId = isSuperAdmin
    ? newUserCampusId
    : (user?.campusId ?? "");

  const { data: modalDepartments = [] } = useQuery({
    queryKey: ["departments", "modal", targetUserCampusId],
    queryFn: () =>
      apiRequest<Department[]>("/api/departments", {
        params:
          isSuperAdmin && targetUserCampusId
            ? { campusId: targetUserCampusId }
            : undefined,
      }),
    enabled: isAuthenticated && isOrgAdmin && addUserOpen && Boolean(targetUserCampusId),
  });

  const { data: staffUsers = [], isLoading: staffLoading } = useQuery({
    queryKey: ["users", staffRoleFilter || "all", staffCampusFilter || "all"],
    queryFn: () =>
      apiRequest<User[]>("/api/auth/users", {
        params: {
          role: staffRoleFilter || undefined,
          campusId: isSuperAdmin && staffCampusFilter ? staffCampusFilter : undefined,
        },
      }),
    enabled: isAuthenticated && isOrgAdmin,
  });

  // Mutations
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
          campusId: isSuperAdmin ? newDeptCampusId : user?.campusId ?? undefined,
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

  return (
    <AppShell>
      {/* Top Integrated Header */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-[24px] font-semibold leading-tight tracking-[-0.015em] text-[#182230]">
              Institutional Organization &amp; Governance
            </h1>
            <p className="mt-1 text-[12.5px] text-[#4F5B6B]">
              {isSuperAdmin
                ? "Bahria University Head Office — Manage all campuses, departments, accredited degree programs, and QA staff."
                : `${user?.campus?.name ?? "Campus"} — Manage academic departments, degree programs, auditors, and focal persons.`}
            </p>
          </div>

          {isOrgAdmin && (
            <div className="flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#E2DACB] p-0.5">
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setTab("campuses")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                    effectiveTab === "campuses"
                      ? "bg-[#0D213D] text-[#F4F0E6]"
                      : "text-[#4F5B6B] hover:text-[#182230]"
                  )}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Campuses ({campuses.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab("departments")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                  effectiveTab === "departments"
                    ? "bg-[#0D213D] text-[#F4F0E6]"
                    : "text-[#4F5B6B] hover:text-[#182230]"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                Departments &amp; Degrees ({departments.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("staff")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer",
                  effectiveTab === "staff"
                    ? "bg-[#0D213D] text-[#F4F0E6]"
                    : "text-[#4F5B6B] hover:text-[#182230]"
                )}
              >
                <Users className="h-3.5 w-3.5" />
                Staff &amp; Roles ({staffUsers.length})
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 px-5 py-5 lg:px-6 lg:py-6">
        {!isOrgAdmin ? (
          <div className="flex flex-col items-center justify-center rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-6 py-14 text-center">
            <ShieldAlert className="h-8 w-8 text-[#9A5B13]" />
            <h2 className="mt-3 font-serif text-[19px] font-semibold text-[#182230]">
              Restricted to Quality Directorate Administrators
            </h2>
            <p className="mt-1 max-w-md text-[12.5px] text-[#4F5B6B]">
              Only Super Admins (BU Head Office) and Campus QA Admins can manage campuses, departments, degree programs, and staff accounts.
            </p>
          </div>
        ) : effectiveTab === "campuses" && isSuperAdmin ? (
          /* TAB 1: CAMPUSES (SUPER_ADMIN ONLY) */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[19px] font-semibold text-[#182230]">
                  Campuses &amp; Constituent Units
                </h2>
                <p className="text-[12px] text-[#4F5B6B]">
                  All Bahria University campuses, health science units, institutes, and schools across Pakistan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddCampusOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#D4A017]" />
                Add Campus / Branch
              </button>
            </div>

            {campusesLoading ? (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-md border border-[#CFC6B4] parchment-skeleton"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {campuses.map((c) => (
                  <article
                    key={c.id}
                    className="flex flex-col justify-between rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-4 transition-colors hover:border-[#0D213D]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11.5px] font-semibold text-[#0D213D]">
                          {c.code}
                        </span>
                        <span className="rounded border border-[#B8860B]/35 bg-[#EFE5C8]/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7A5907]">
                          {c.type.replace(/_/g, " ")}
                        </span>
                      </div>
                      <h3 className="mt-2 font-serif text-[17px] font-semibold leading-snug text-[#182230]">
                        {c.name}
                      </h3>
                      <div className="mt-1 flex items-center gap-1 text-[12px] text-[#4F5B6B]">
                        <MapPin className="h-3.5 w-3.5" />
                        {c.city}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#CFC6B4] pt-2.5 font-mono text-[11px] text-[#4F5B6B] tabular-nums">
                      <span>{c._count?.departments ?? 0} departments</span>
                      <span>{c._count?.users ?? 0} staff users</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : effectiveTab === "departments" ? (
          /* TAB 2: DEPARTMENTS & DEGREE PROGRAMS */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                {isSuperAdmin ? (
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="org-dept-campus"
                      className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]"
                    >
                      Campus
                    </label>
                    <select
                      id="org-dept-campus"
                      value={deptCampusFilter}
                      onChange={(e) => setDeptCampusFilter(e.target.value)}
                      className="min-w-[220px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-1.5 text-[12.5px] font-medium text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                  <span className="rounded border border-[#3E6250]/40 bg-[#DCE8E0] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#284436]">
                    SCOPE: {user?.campus?.code} · {user?.campus?.name}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isSuperAdmin && !newDeptCampusId && campuses[0]) {
                    setNewDeptCampusId(deptCampusFilter || campuses[0].id);
                  }
                  setAddDeptOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#D4A017]" />
                Add Department
              </button>
            </div>

            {deptsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-md border border-[#CFC6B4] parchment-skeleton"
                  />
                ))}
              </div>
            ) : departments.length === 0 ? (
              <div className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-6 py-12 text-center">
                <p className="text-[14px] font-semibold text-[#182230]">
                  No departments configured for this scope
                </p>
                <p className="mt-1 text-[12px] text-[#4F5B6B]">
                  Add your first academic department to register accredited degree programs.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {departments.map((dept) => {
                  const isExpanded = expandedDeptIds[dept.id] ?? true;
                  const programs = dept.programs ?? [];

                  return (
                    <article
                      key={dept.id}
                      className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleDeptExpand(dept.id)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-[#4F5B6B]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#4F5B6B]" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {dept.campus && (
                                <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#F4F0E6]">
                                  {dept.campus.code}
                                </span>
                              )}
                              <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0D213D]">
                                {dept.code}
                              </span>
                              <span className="font-serif text-[17px] font-semibold text-[#182230]">
                                {dept.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[12px] text-[#4F5B6B]">
                              {dept.faculty} ·{" "}
                              <span className="font-mono text-[11px] tabular-nums">
                                {programs.length} degree program
                                {programs.length === 1 ? "" : "s"}
                              </span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setAddProgramDept(dept)}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-[#0D213D] bg-[#EFEAE0] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0D213D] transition-colors hover:bg-[#0D213D] hover:text-[#F4F0E6] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Degree Program
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[#CFC6B4] bg-[#EFEAE0]/55 px-4 py-3">
                          {programs.length === 0 ? (
                            <p className="text-[12px] text-[#4F5B6B]">
                              No degree programs added yet.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                              {programs.map((prog) => (
                                <div
                                  key={prog.id}
                                  className="flex items-start justify-between gap-2 rounded border border-[#CFC6B4] bg-[#F4F0E6] p-3"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#0D213D]" />
                                      <span className="font-mono text-[12px] font-semibold text-[#0D213D]">
                                        {prog.code}
                                      </span>
                                      {prog.accreditationBody && (
                                        <span className="rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#284436]">
                                          {prog.accreditationBody}
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 text-[12.5px] font-medium text-[#182230]">
                                      {prog.name}
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-[#4F5B6B]">
                                      {prog.level}
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={deleteProgramMutation.isPending}
                                    onClick={() =>
                                      deleteProgramMutation.mutate({
                                        departmentId: dept.id,
                                        programId: prog.id,
                                      })
                                    }
                                    title="Delete degree program"
                                    className="rounded border border-[#A63232]/35 bg-[#F0DADA]/65 p-1.5 text-[#8B2626] hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* TAB 3: STAFF & ROLES */
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                    Role
                  </label>
                  <select
                    value={staffRoleFilter}
                    onChange={(e) => setStaffRoleFilter(e.target.value)}
                    className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                    <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                      Campus
                    </label>
                    <select
                      value={staffCampusFilter}
                      onChange={(e) => setStaffCampusFilter(e.target.value)}
                      className="min-w-[200px] rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2.5 py-1.5 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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

              <button
                type="button"
                onClick={() => {
                  if (isSuperAdmin && !newUserCampusId && campuses[0]) {
                    setNewUserCampusId(campuses[0].id);
                  }
                  setAddUserOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#D4A017]" />
                Create Account
              </button>
            </div>

            <div className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
              {staffLoading ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded border border-[#CFC6B4] parchment-skeleton"
                    />
                  ))}
                </div>
              ) : staffUsers.length === 0 ? (
                <div className="px-6 py-12 text-center text-[13px] text-[#4F5B6B]">
                  No staff accounts match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                        <th className="px-4 py-2.5">Name &amp; Email</th>
                        <th className="px-4 py-2.5">Role</th>
                        <th className="px-4 py-2.5">Campus</th>
                        <th className="px-4 py-2.5">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#CFC6B4] text-[12.5px]">
                      {staffUsers.map((u) => (
                        <tr
                          key={u.id}
                          className="transition-colors hover:bg-[#EFEAE0]/70"
                        >
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#182230]">
                              {u.fullName}
                            </div>
                            <div className="font-mono text-[11px] text-[#4F5B6B]">
                              {u.email}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded border border-[#B8860B]/40 bg-[#EFE5C8] px-2 py-0.5 text-[11px] font-semibold text-[#7A5907]">
                              {getRoleLabel(u.role)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11.5px] text-[#0D213D]">
                            {u.campus
                              ? `${u.campus.code} · ${u.campus.name}`
                              : "BU Head Office"}
                          </td>
                          <td className="px-4 py-3">
                            {u.department ? (
                              <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11px] text-[#182230]">
                                {u.department.code} · {u.department.name}
                              </span>
                            ) : (
                              <span className="text-[#4F5B6B]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Modal 1: Add Campus / Branch */}
      {addCampusOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Add Campus / Constituent Unit
              </h2>
              <button
                type="button"
                onClick={() => setAddCampusOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCampusMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Campus Code
                  </label>
                  <input
                    type="text"
                    required
                    value={campusCode}
                    onChange={(e) => setCampusCode(e.target.value)}
                    placeholder="e.g., QTA"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Unit Type
                  </label>
                  <select
                    value={campusType}
                    onChange={(e) => setCampusType(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Campus / Unit Name
                </label>
                <input
                  type="text"
                  required
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  placeholder="e.g., Quetta Constituent Campus"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  City
                </label>
                <input
                  type="text"
                  required
                  value={campusCity}
                  onChange={(e) => setCampusCity(e.target.value)}
                  placeholder="e.g., Quetta"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddCampusOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createCampusMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {createCampusMutation.isPending ? "Saving..." : "Create Campus"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Add Department */}
      {addDeptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Add Academic Department
              </h2>
              <button
                type="button"
                onClick={() => setAddDeptOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createDeptMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              {isSuperAdmin && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Target Campus
                  </label>
                  <select
                    required
                    value={newDeptCampusId}
                    onChange={(e) => setNewDeptCampusId(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Department Code
                </label>
                <input
                  type="text"
                  required
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value)}
                  placeholder="e.g., AI, LAW, BBA"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Department Name
                </label>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="e.g., Department of Artificial Intelligence"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Faculty / School
                </label>
                <input
                  type="text"
                  required
                  value={newDeptFaculty}
                  onChange={(e) => setNewDeptFaculty(e.target.value)}
                  placeholder="e.g., School of Engineering & Applied Sciences"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddDeptOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createDeptMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {createDeptMutation.isPending ? "Saving..." : "Create Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Add Degree Program */}
      {addProgramDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <div>
                <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                  Add Degree Program
                </h2>
                <p className="text-[11.5px] text-[#4F5B6B]">
                  {addProgramDept.code} · {addProgramDept.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddProgramDept(null)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createProgramMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Program Code
                  </label>
                  <input
                    type="text"
                    required
                    value={progCode}
                    onChange={(e) => setProgCode(e.target.value)}
                    placeholder="e.g., BS-DS"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Level
                  </label>
                  <select
                    value={progLevel}
                    onChange={(e) => setProgLevel(e.target.value as ProgramLevel)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Degree Title
                </label>
                <input
                  type="text"
                  required
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                  placeholder="e.g., BS Data Science"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Accreditation Body (Optional)
                </label>
                <input
                  type="text"
                  list="accreditation-bodies"
                  value={progAccreditation}
                  onChange={(e) => setProgAccreditation(e.target.value)}
                  placeholder="e.g., NCEAC, PEC, NBEAC, PBC, HEC"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
                <datalist id="accreditation-bodies">
                  {ACCREDITATION_SUGGESTIONS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddProgramDept(null)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createProgramMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {createProgramMutation.isPending ? "Saving..." : "Add Program"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Create Staff Account */}
      {addUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <h2 className="font-serif text-[18px] font-semibold text-[#182230]">
                Create Staff Account
              </h2>
              <button
                type="button"
                onClick={() => setAddUserOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createUserMutation.mutate();
              }}
              className="space-y-4 p-5"
            >
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newUserFullName}
                  onChange={(e) => setNewUserFullName(e.target.value)}
                  placeholder="e.g., Dr. Tariq Mehmood"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="user@bu-qa.edu.pk"
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Initial Password
                  </label>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Role
                </label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Assigned Campus
                  </label>
                  <select
                    required
                    value={newUserCampusId}
                    onChange={(e) => {
                      setNewUserCampusId(e.target.value);
                      setNewUserDeptId("");
                    }}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Assigned Department
                  </label>
                  <select
                    required
                    value={newUserDeptId}
                    onChange={(e) => setNewUserDeptId(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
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

              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setAddUserOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createUserMutation.isPending}
                  className="rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  {createUserMutation.isPending ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
