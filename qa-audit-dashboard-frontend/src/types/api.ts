export enum UserRole {
  QA_ADMIN = "QA_ADMIN",
  AUDITOR = "AUDITOR",
  DEPT_FOCAL_PERSON = "DEPT_FOCAL_PERSON",
}

export enum CycleStatus {
  DRAFT = "DRAFT",
  ACTIVE = "ACTIVE",
  COMPLETED = "COMPLETED",
  ARCHIVED = "ARCHIVED",
}

export enum RatingValue {
  COMPLIANT = "COMPLIANT",
  PARTIALLY_COMPLIANT = "PARTIALLY_COMPLIANT",
  NON_COMPLIANT = "NON_COMPLIANT",
  NA = "NA",
}

export enum ObservationSeverity {
  MAJOR_NC = "MAJOR_NC",
  MINOR_NC = "MINOR_NC",
  OFI = "OFI",
}

export enum ObservationStatus {
  OPEN = "OPEN",
  CAP_SUBMITTED = "CAP_SUBMITTED",
  VERIFIED_CLOSED = "VERIFIED_CLOSED",
  REOPENED = "REOPENED",
}

export enum CapStatus {
  PENDING = "PENDING",
  SUBMITTED = "SUBMITTED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export interface DepartmentSummary {
  id: string;
  code: string;
  name: string;
  faculty?: string;
}

export interface Department extends DepartmentSummary {
  faculty: string;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    users?: number;
    assignments?: number;
    observations?: number;
  };
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  departmentId: string | null;
  isActive?: boolean;
  department: DepartmentSummary | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export interface Criterion {
  id: string;
  cycleId: string;
  code: string;
  category: string;
  title: string;
  description: string;
  sortOrder: number;
  createdAt: string;
}

export interface AuditAssignment {
  id: string;
  cycleId: string;
  departmentId: string;
  auditorId: string;
  assignedAt: string;
  department?: DepartmentSummary;
  auditor?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface AuditCycle {
  id: string;
  title: string;
  academicTerm: string;
  startDate: string;
  endDate: string;
  status: CycleStatus;
  createdById?: string;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    criteria: number;
    assignments: number;
    observations: number;
  };
  criteria?: Criterion[];
  assignments?: AuditAssignment[];
  assignedDepartments?: DepartmentSummary[];
  departmentAssignmentStatus?: {
    assigned: boolean;
    auditors: { id: string; fullName: string; email: string }[];
  };
}

export interface Evidence {
  id: string;
  cycleId: string;
  departmentId: string;
  criterionId: string;
  uploadedById: string;
  fileName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string | null;
  uploadedAt: string;
  uploadedBy?: {
    id: string;
    fullName: string;
    email: string;
  };
  criterion?: {
    id: string;
    code: string;
    title: string;
  };
  department?: DepartmentSummary;
}

export interface CriterionRating {
  id: string;
  cycleId: string;
  departmentId: string;
  criterionId: string;
  auditorId: string;
  rating: RatingValue;
  remarks: string | null;
  ratedAt: string;
  updatedAt: string;
  auditor?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface CorrectiveActionPlan {
  id: string;
  observationId: string;
  submittedById: string;
  rootCause: string;
  correctiveAction: string;
  responsiblePerson: string;
  targetDate: string;
  status: CapStatus;
  revisionCount: number;
  verificationRemarks: string | null;
  verifiedById: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  submittedBy?: {
    id: string;
    fullName: string;
    email: string;
  };
  verifiedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface Observation {
  id: string;
  cycleId: string;
  departmentId: string;
  criterionId: string;
  auditorId: string;
  severity: ObservationSeverity;
  title: string;
  description: string;
  status: ObservationStatus;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  isOverdue: boolean;
  department: DepartmentSummary;
  criterion: {
    id: string;
    code: string;
    category?: string;
    title: string;
  };
  auditor: {
    id: string;
    fullName: string;
    email: string;
  };
  cap: CorrectiveActionPlan | null;
  cycle?: {
    id: string;
    title: string;
    academicTerm: string;
    status: CycleStatus;
  };
}

export interface PaginatedObservationsResponse {
  items: Observation[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface DashboardDepartmentCompliance {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  compliancePercent: number;
  ratedCriteria: number;
  totalCriteria: number;
  openObservations: number;
  overdueCaps: number;
}

export interface DashboardOverdueCap {
  observationId: string;
  title: string;
  severity: ObservationSeverity;
  departmentCode: string;
  departmentName: string;
  responsiblePerson: string;
  targetDate: string;
  daysOverdue: number;
  status: ObservationStatus;
}

export interface DashboardSummary {
  cycle: {
    id: string;
    title: string;
    academicTerm: string;
    startDate: string;
    endDate: string;
    status: CycleStatus;
  } | null;
  kpis: {
    overallCompliancePercent: number;
    activeCyclesCount: number;
    totalObservations: number;
    openObservations: number;
    majorNcOpen: number;
    minorNcOpen: number;
    ofiOpen: number;
    closedObservations: number;
    overdueCapsCount: number;
  };
  departmentCompliance: DashboardDepartmentCompliance[];
  observationsBySeverity: Record<ObservationSeverity, number>;
  observationsByStatus: Record<ObservationStatus, number>;
  overdueCaps: DashboardOverdueCap[];
}

export interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
}

export interface ComplianceStats {
  compliancePercent: number;
  compliantCount: number;
  partiallyCompliantCount: number;
  nonCompliantCount: number;
  naCount: number;
  applicableCount: number;
  totalRated: number;
}

export interface ChecklistCriterion extends Criterion {
  evidences: Evidence[];
  rating: CriterionRating | null;
  observations: (Omit<Observation, "department" | "criterion" | "isOverdue"> & {
    auditor: { id: string; fullName: string; email: string };
    cap: CorrectiveActionPlan | null;
  })[];
}

export interface ChecklistResponse {
  cycle: {
    id: string;
    title: string;
    academicTerm: string;
    startDate: string;
    endDate: string;
    status: CycleStatus;
  };
  department: {
    id: string;
    code: string;
    name: string;
    faculty: string;
  };
  compliance: ComplianceStats;
  criteria: ChecklistCriterion[];
}

export interface ObservationDetail extends Observation {
  criterion: {
    id: string;
    code: string;
    category: string;
    title: string;
    description: string;
  };
  auditLogs: AuditLog[];
}
