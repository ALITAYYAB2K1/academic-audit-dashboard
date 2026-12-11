export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  CAMPUS_ADMIN = "CAMPUS_ADMIN",
  AUDITOR = "AUDITOR",
  DEPT_FOCAL_PERSON = "DEPT_FOCAL_PERSON",
}

export enum ProgramLevel {
  UNDERGRADUATE = "UNDERGRADUATE",
  GRADUATE = "GRADUATE",
  POSTGRADUATE = "POSTGRADUATE",
  DIPLOMA = "DIPLOMA",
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

export enum RatingSource {
  SELF_ASSESSMENT = "SELF_ASSESSMENT",
  AUDITOR_RATING = "AUDITOR_RATING",
}

export enum EvidenceReviewStatus {
  PENDING = "PENDING",
  ACCEPTED = "ACCEPTED",
  NEEDS_REVISION = "NEEDS_REVISION",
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

export enum NotificationType {
  AUDITOR_ASSIGNED = "AUDITOR_ASSIGNED",
  OBSERVATION_LOGGED = "OBSERVATION_LOGGED",
  CAP_SUBMITTED = "CAP_SUBMITTED",
  CAP_REOPENED = "CAP_REOPENED",
  CAP_CLOSED = "CAP_CLOSED",
  CAP_DUE_SOON = "CAP_DUE_SOON",
  CAP_OVERDUE_ESCALATED = "CAP_OVERDUE_ESCALATED",
  EVIDENCE_REVIEWED = "EVIDENCE_REVIEWED",
}

export interface CampusSummary {
  id: string;
  code: string;
  name: string;
  city?: string;
  type?: string;
}

export interface Campus extends CampusSummary {
  city: string;
  type: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    departments: number;
    users: number;
  };
}

export interface ProgramSummary {
  id: string;
  code: string;
  name: string;
  level?: ProgramLevel;
  accreditationBody?: string | null;
}

export interface Program extends ProgramSummary {
  departmentId: string;
  level: ProgramLevel;
  accreditationBody: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DepartmentSummary {
  id: string;
  code: string;
  name: string;
  faculty?: string;
  campusId?: string;
  campus?: CampusSummary;
}

export interface Department extends DepartmentSummary {
  campusId: string;
  faculty: string;
  campus?: CampusSummary;
  programs?: Program[];
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    users?: number;
    assignments?: number;
    observations?: number;
    programs?: number;
  };
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  campusId: string | null;
  departmentId: string | null;
  isActive?: boolean;
  campus: CampusSummary | null;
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

export interface TemplateCriterion {
  id: string;
  templateId: string;
  code: string;
  category: string;
  title: string;
  description: string;
  weight: number;
  sortOrder: number;
}

export interface ChecklistTemplate {
  id: string;
  code: string;
  name: string;
  accreditationBody: string;
  description: string;
  isSystem: boolean;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
  items: TemplateCriterion[];
  _count?: {
    items: number;
  };
}

export interface Criterion {
  id: string;
  cycleId: string;
  code: string;
  category: string;
  title: string;
  description: string;
  weight: number;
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
  campusId?: string | null;
  campus?: CampusSummary | null;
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
  programId: string | null;
  criterionId: string;
  uploadedById: string;
  fileName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  notes: string | null;
  reviewStatus: EvidenceReviewStatus;
  reviewRemarks: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  uploadedAt: string;
  program?: ProgramSummary | null;
  uploadedBy?: {
    id: string;
    fullName: string;
    email: string;
  };
  reviewedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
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
  ratedById: string;
  source: RatingSource;
  rating: RatingValue;
  remarks: string | null;
  ratedAt: string;
  updatedAt: string;
  ratedBy?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface CapEvidence {
  id: string;
  capId: string;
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
  escalatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  evidences?: CapEvidence[];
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
  programId: string | null;
  criterionId: string;
  auditorId: string;
  carriedFromObservationId: string | null;
  severity: ObservationSeverity;
  title: string;
  description: string;
  status: ObservationStatus;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  isOverdue: boolean;
  department: DepartmentSummary;
  program?: ProgramSummary | null;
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

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  unreadCount: number;
}

export interface DashboardDepartmentCompliance {
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  campusId: string;
  campusCode: string;
  campusName: string;
  programsCount: number;
  compliancePercent: number;
  weightedCompliancePercent: number;
  selfAssessedPercent: number;
  readinessGap: number;
  ratedCriteria: number;
  totalCriteria: number;
  openObservations: number;
  overdueCaps: number;
}

export interface DashboardCampusComparison {
  campusId: string;
  campusCode: string;
  campusName: string;
  city: string;
  departmentCount: number;
  compliancePercent: number;
  weightedCompliancePercent: number;
  openObservations: number;
  overdueCaps: number;
}

export interface DashboardCycleTrend {
  cycleId: string;
  academicTerm: string;
  title: string;
  overallWeightedPercent: number;
  departmentScores: {
    departmentCode: string;
    campusCode: string;
    weightedPercent: number;
  }[];
}

export interface DashboardOverdueCap {
  observationId: string;
  title: string;
  severity: ObservationSeverity;
  departmentCode: string;
  departmentName: string;
  campusCode: string;
  programCode: string | null;
  responsiblePerson: string;
  targetDate: string;
  daysOverdue: number;
  status: ObservationStatus;
  isEscalated: boolean;
}

export interface AuditLog {
  id: string;
  actorId?: string;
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

export interface DashboardSummary {
  cycle: {
    id: string;
    title: string;
    academicTerm: string;
    startDate: string;
    endDate: string;
    status: CycleStatus;
    campusId?: string | null;
  } | null;
  availableCycles: {
    id: string;
    title: string;
    academicTerm: string;
    startDate: string;
    endDate: string;
    status: CycleStatus;
    campusId?: string | null;
  }[];
  kpis: {
    overallCompliancePercent: number;
    weightedCompliancePercent: number;
    selfAssessedCompliancePercent: number;
    readinessGap: number;
    activeCyclesCount: number;
    totalObservations: number;
    openObservations: number;
    majorNcOpen: number;
    minorNcOpen: number;
    ofiOpen: number;
    closedObservations: number;
    overdueCapsCount: number;
    escalatedCapsCount: number;
  };
  departmentCompliance: DashboardDepartmentCompliance[];
  campusComparison: DashboardCampusComparison[];
  cycleTrends: DashboardCycleTrend[];
  observationsBySeverity: Record<ObservationSeverity, number>;
  observationsByStatus: Record<ObservationStatus, number>;
  overdueCaps: DashboardOverdueCap[];
  recentLogs: AuditLog[];
}

export interface ComplianceStats {
  compliancePercent: number;
  weightedCompliancePercent: number;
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
  auditorRating: CriterionRating | null;
  selfRating: CriterionRating | null;
  observations: (Omit<Observation, "department" | "criterion" | "isOverdue"> & {
    program?: ProgramSummary | null;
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
    campusId: string;
    campus?: CampusSummary;
    programs: ProgramSummary[];
  };
  compliance: ComplianceStats;
  auditorCompliance: ComplianceStats;
  selfCompliance: ComplianceStats;
  readinessGap: number;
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
