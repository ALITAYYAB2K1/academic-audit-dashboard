"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiDownloadBlob, apiRequest } from "@/lib/api";
import { cn, formatFileSize } from "@/lib/utils";
import {
  ChecklistCriterion,
  CycleStatus,
  ObservationSeverity,
  ProgramSummary,
  RatingValue,
  UserRole,
} from "@/types/api";
import {
  EvidenceReviewBadge,
  ObservationStatusBadge,
  RatingBadge,
  SeverityBadge,
  WeightBadge,
} from "@/components/ui/status-badge";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const RATING_OPTIONS: {
  value: RatingValue;
  label: string;
  activeClass: string;
}[] = [
  {
    value: RatingValue.COMPLIANT,
    label: "Compliant",
    activeClass: "bg-[#3E6250] text-[#F4F0E6] border-[#3E6250]",
  },
  {
    value: RatingValue.PARTIALLY_COMPLIANT,
    label: "Partial",
    activeClass: "bg-[#9A5B13] text-[#F4F0E6] border-[#9A5B13]",
  },
  {
    value: RatingValue.NON_COMPLIANT,
    label: "Non-Comp",
    activeClass: "bg-[#A63232] text-[#F4F0E6] border-[#A63232]",
  },
  {
    value: RatingValue.NA,
    label: "N.A.",
    activeClass: "bg-[#4F5B6B] text-[#F4F0E6] border-[#4F5B6B]",
  },
];

interface CriterionLedgerRowProps {
  cycleId: string;
  departmentId: string;
  cycleStatus: CycleStatus;
  criterion: ChecklistCriterion;
  programs: ProgramSummary[];
  userRole: UserRole;
  userDepartmentId: string | null;
}

export function CriterionLedgerRow({
  cycleId,
  departmentId,
  cycleStatus,
  criterion,
  programs,
  userRole,
  userDepartmentId,
}: CriterionLedgerRowProps) {
  const queryClient = useQueryClient();
  const isCycleActive = cycleStatus === CycleStatus.ACTIVE;

  const canUploadEvidence =
    userRole === UserRole.DEPT_FOCAL_PERSON &&
    userDepartmentId === departmentId &&
    isCycleActive;

  const canDeleteEvidence =
    userRole === UserRole.SUPER_ADMIN ||
    userRole === UserRole.CAMPUS_ADMIN ||
    (userRole === UserRole.DEPT_FOCAL_PERSON &&
      userDepartmentId === departmentId &&
      isCycleActive);

  const canScoreAndObserve = userRole === UserRole.AUDITOR && isCycleActive;
  const canSelfAssess =
    userRole === UserRole.DEPT_FOCAL_PERSON &&
    userDepartmentId === departmentId &&
    isCycleActive;
  const canReviewEvidence =
    (userRole === UserRole.AUDITOR ||
      userRole === UserRole.SUPER_ADMIN ||
      userRole === UserRole.CAMPUS_ADMIN) &&
    isCycleActive;

  const activeRatingSource = canSelfAssess
    ? criterion.selfRating
    : (criterion.auditorRating ?? criterion.rating);

  // Rating local state (binds to auditor rating for AUDITOR, self rating for FOCAL)
  const [selectedRating, setSelectedRating] = useState<RatingValue | "">(
    activeRatingSource?.rating ?? ""
  );
  const [remarks, setRemarks] = useState<string>(
    activeRatingSource?.remarks ?? ""
  );

  // Inline Evidence Revision Remarks state
  const [reviewingEvId, setReviewingEvId] = useState<string | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState("");

  // Evidence Upload Modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [evidenceProgramId, setEvidenceProgramId] = useState("");
  const [notes, setNotes] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);

  // Log Observation Modal state
  const [obsOpen, setObsOpen] = useState(false);
  const [obsSeverity, setObsSeverity] = useState<ObservationSeverity>(
    ObservationSeverity.MINOR_NC
  );
  const [obsProgramId, setObsProgramId] = useState("");
  const [obsTitle, setObsTitle] = useState("");
  const [obsDescription, setObsDescription] = useState("");

  const invalidateChecklist = () => {
    void queryClient.invalidateQueries({
      queryKey: ["checklist", cycleId, departmentId],
    });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
  };

  const saveRatingMutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/ratings", {
        method: "PUT",
        body: {
          cycleId,
          departmentId,
          criterionId: criterion.id,
          rating: selectedRating,
          remarks: remarks.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success(`Rating saved for ${criterion.code}.`);
      invalidateChecklist();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to save rating."
      );
    },
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      if (!file) throw new Error("No file selected");
      formData.append("file", file);
      formData.append("cycleId", cycleId);
      formData.append("criterionId", criterion.id);
      if (evidenceProgramId) {
        formData.append("programId", evidenceProgramId);
      }
      if (notes.trim()) {
        formData.append("notes", notes.trim());
      }
      return apiRequest("/api/evidence", {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success(`Evidence uploaded for ${criterion.code}.`);
      setUploadOpen(false);
      setFile(null);
      setEvidenceProgramId("");
      setNotes("");
      setFileError(null);
      invalidateChecklist();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : "Failed to upload evidence.";
      setFileError(msg);
      toast.error(msg);
    },
  });

  const deleteEvidenceMutation = useMutation({
    mutationFn: (evidenceId: string) =>
      apiRequest(`/api/evidence/${evidenceId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Evidence file deleted.");
      invalidateChecklist();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to delete evidence."
      );
    },
  });

  const reviewEvidenceMutation = useMutation({
    mutationFn: ({
      evidenceId,
      reviewStatus,
      reviewRemarksText,
    }: {
      evidenceId: string;
      reviewStatus: "ACCEPTED" | "NEEDS_REVISION";
      reviewRemarksText?: string;
    }) =>
      apiRequest(`/api/evidence/${evidenceId}/review`, {
        method: "PATCH",
        body: {
          reviewStatus,
          reviewRemarks: reviewRemarksText?.trim() || undefined,
        },
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.reviewStatus === "ACCEPTED"
          ? "Evidence accepted."
          : "Revision requested from department focal person."
      );
      setReviewingEvId(null);
      setReviewRemarks("");
      invalidateChecklist();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to review evidence."
      );
    },
  });

  const createObsMutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/observations", {
        method: "POST",
        body: {
          cycleId,
          departmentId,
          criterionId: criterion.id,
          programId: obsProgramId || undefined,
          severity: obsSeverity,
          title: obsTitle.trim(),
          description: obsDescription.trim(),
        },
      }),
    onSuccess: () => {
      toast.success(`Observation logged against ${criterion.code}.`);
      setObsOpen(false);
      setObsProgramId("");
      setObsTitle("");
      setObsDescription("");
      setObsSeverity(ObservationSeverity.MINOR_NC);
      invalidateChecklist();
      void queryClient.invalidateQueries({ queryKey: ["observations"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to log observation."
      );
    },
  });

  async function handleDownload(evidenceId: string, fileName: string) {
    try {
      await apiDownloadBlob(`/api/evidence/${evidenceId}/download`, fileName);
      toast.success(`Downloaded ${fileName}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to download file."
      );
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const chosen = e.target.files?.[0] ?? null;
    if (!chosen) {
      setFile(null);
      return;
    }
    if (chosen.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setFileError(
        `File exceeds 5 MB limit (${formatFileSize(chosen.size)} selected).`
      );
      return;
    }
    setFile(chosen);
  }

  function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setFileError("Please select a file (.pdf, .png, .jpg, .jpeg, .docx).");
      return;
    }
    uploadEvidenceMutation.mutate();
  }

  function handleObsSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!obsTitle.trim() || !obsDescription.trim()) {
      toast.error("Provide both an observation title and description.");
      return;
    }
    createObsMutation.mutate();
  }

  return (
    <article className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      <div className="grid grid-cols-1 divide-y divide-[#CFC6B4] lg:grid-cols-[28%_34%_38%] lg:divide-x lg:divide-y-0">
        {/* Column 1: Criterion Specification (28%) */}
        <div className="p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11.5px] font-medium text-[#0D213D]">
              {criterion.code}
            </span>
            <WeightBadge weight={criterion.weight ?? 1} />
            <span className="rounded border border-[#B8860B]/35 bg-[#EFE5C8]/75 px-2 py-0.5 text-[10.5px] font-semibold text-[#7A5907]">
              {criterion.category}
            </span>
          </div>
          <h3 className="mt-2.5 text-[14px] font-semibold leading-snug text-[#182230]">
            {criterion.title}
          </h3>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#4F5B6B]">
            {criterion.description}
          </p>
        </div>

        {/* Column 2: Departmental Evidence Vault (32%) */}
        <div className="flex flex-col justify-between p-4">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
                Evidence Vault ({criterion.evidences.length})
              </span>
            </div>

            {criterion.evidences.length === 0 ? (
              <div className="rounded border border-dashed border-[#CFC6B4] bg-[#EFEAE0]/60 px-3 py-4 text-center text-[11.5px] text-[#4F5B6B]">
                No evidence documents uploaded yet.
              </div>
            ) : (
              <ul className="space-y-2">
                {criterion.evidences.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded border border-[#CFC6B4] bg-[#EFEAE0]/80 px-2.5 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#0D213D]" />
                          <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1 py-0 font-mono text-[9.5px] font-semibold text-[#F4F0E6] tabular-nums">
                            v{ev.version ?? 1}
                          </span>
                          <span
                            className="truncate text-[12px] font-semibold text-[#182230]"
                            title={ev.fileName}
                          >
                            {ev.fileName}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                          <span>{formatFileSize(ev.sizeBytes)}</span>
                          <EvidenceReviewBadge
                            status={ev.reviewStatus}
                            className="px-1.5 py-0 text-[9.5px]"
                          />
                          {ev.program && (
                            <span className="rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#284436]">
                              {ev.program.code}
                            </span>
                          )}
                        </div>
                        {ev.reviewRemarks && (
                          <p className="mt-1 rounded border border-[#A63232]/25 bg-[#F0DADA]/50 px-2 py-1 text-[11px] text-[#8B2626]">
                            Review: {ev.reviewRemarks}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDownload(ev.id, ev.fileName)}
                          title="Download evidence"
                          className="rounded border border-[#CFC6B4] bg-[#F4F0E6] p-1.5 text-[#0D213D] transition-colors hover:border-[#0D213D] hover:bg-[#0D213D] hover:text-[#F4F0E6] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        {canDeleteEvidence && (
                          <button
                            type="button"
                            disabled={deleteEvidenceMutation.isPending}
                            onClick={() => deleteEvidenceMutation.mutate(ev.id)}
                            title="Delete evidence"
                            className="rounded border border-[#A63232]/35 bg-[#F0DADA]/65 p-1.5 text-[#8B2626] transition-colors hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Auditor Evidence Review Controls */}
                    {canReviewEvidence && (
                      <div className="mt-2 border-t border-[#CFC6B4]/75 pt-2">
                        {reviewingEvId === ev.id ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={reviewRemarks}
                              onChange={(e) => setReviewRemarks(e.target.value)}
                              placeholder="Specify required revision..."
                              className="w-full rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2 py-1 text-[11.5px] text-[#182230]"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewingEvId(null);
                                  setReviewRemarks("");
                                }}
                                className="rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2 py-0.5 text-[10.5px] font-semibold text-[#4F5B6B] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !reviewRemarks.trim() ||
                                  reviewEvidenceMutation.isPending
                                }
                                onClick={() =>
                                  reviewEvidenceMutation.mutate({
                                    evidenceId: ev.id,
                                    reviewStatus: "NEEDS_REVISION",
                                    reviewRemarksText: reviewRemarks,
                                  })
                                }
                                className="rounded bg-[#A63232] px-2 py-0.5 text-[10.5px] font-semibold text-[#F4F0E6] disabled:opacity-50 cursor-pointer"
                              >
                                Send Revision Request
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reviewEvidenceMutation.isPending}
                              onClick={() =>
                                reviewEvidenceMutation.mutate({
                                  evidenceId: ev.id,
                                  reviewStatus: "ACCEPTED",
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#3E6250]/45 bg-[#DCE8E0]/75 px-2 py-0.5 text-[10.5px] font-semibold text-[#284436] hover:bg-[#3E6250] hover:text-[#F4F0E6] cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingEvId(ev.id);
                                setReviewRemarks(ev.reviewRemarks ?? "");
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[#A63232]/40 bg-[#F0DADA]/70 px-2 py-0.5 text-[10.5px] font-semibold text-[#8B2626] hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Request Revision
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {canUploadEvidence && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded border border-dashed border-[#0D213D]/55 bg-[#EFEAE0] px-3 py-2 text-[12px] font-semibold text-[#0D213D] transition-colors hover:border-[#0D213D] hover:bg-[#EFE5C8]/65 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Evidence / New Version
            </button>
          )}
        </div>

        {/* Column 3: Dual Evaluation & Findings (38%) */}
        <div className="flex flex-col justify-between p-4">
          <div className="space-y-3">
            {/* Side-by-side Self-Assessment vs Auditor Verified Status */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-[#CFC6B4] bg-[#EFEAE0]/80 p-2">
                <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#4F5B6B]">
                  Dept Self-Assessment
                </div>
                <div className="mt-1">
                  {criterion.selfRating ? (
                    <RatingBadge rating={criterion.selfRating.rating} />
                  ) : (
                    <span className="font-mono text-[10.5px] text-[#4F5B6B]">
                      NOT RATED
                    </span>
                  )}
                </div>
                {criterion.selfRating?.remarks && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#4F5B6B]">
                    {criterion.selfRating.remarks}
                  </p>
                )}
              </div>

              <div className="rounded border border-[#CFC6B4] bg-[#E2DACB]/55 p-2">
                <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#0D213D]">
                  Auditor Verified
                </div>
                <div className="mt-1">
                  {criterion.auditorRating ?? criterion.rating ? (
                    <RatingBadge
                      rating={
                        (criterion.auditorRating ?? criterion.rating)!.rating
                      }
                    />
                  ) : (
                    <span className="font-mono text-[10.5px] text-[#4F5B6B]">
                      PENDING
                    </span>
                  )}
                </div>
                {(criterion.auditorRating ?? criterion.rating)?.remarks && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#182230]">
                    {(criterion.auditorRating ?? criterion.rating)?.remarks}
                  </p>
                )}
              </div>
            </div>

            {(canScoreAndObserve || canSelfAssess) && (
              <div className="space-y-2 rounded border border-[#CFC6B4] bg-[#EFEAE0]/50 p-2.5">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0D213D]">
                  {canSelfAssess
                    ? "Update Dept Self-Assessment"
                    : "Update Auditor Rating"}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {RATING_OPTIONS.map((opt) => {
                    const active = selectedRating === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedRating(opt.value)}
                        className={cn(
                          "rounded border px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 cursor-pointer",
                          active
                            ? opt.activeClass
                            : "border-[#CFC6B4] bg-[#F4F0E6] text-[#182230] hover:border-[#B5AA95]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder={
                      canSelfAssess
                        ? "Self-assessment notes (optional)..."
                        : "Auditor verification remarks (optional)..."
                    }
                    className="min-w-0 flex-1 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2.5 py-1.5 text-[12px] text-[#182230] placeholder:text-[#4F5B6B]/65 focus:border-[#0D213D] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!selectedRating || saveRatingMutation.isPending}
                    onClick={() => saveRatingMutation.mutate()}
                    className="inline-flex shrink-0 items-center gap-1 rounded bg-[#0D213D] px-3 py-1.5 text-[11.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5 text-[#D4A017]" />
                    {saveRatingMutation.isPending
                      ? "Saving..."
                      : canSelfAssess
                      ? "Save Self"
                      : "Save Rating"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Findings Bar */}
          <div className="mt-4 border-t border-[#CFC6B4] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
                Linked Findings ({criterion.observations.length})
              </span>
              {canScoreAndObserve && (
                <button
                  type="button"
                  onClick={() => setObsOpen(true)}
                  className="inline-flex items-center gap-1 rounded border border-[#A63232]/45 bg-[#F0DADA]/70 px-2 py-1 text-[11px] font-semibold text-[#8B2626] transition-colors hover:bg-[#A63232] hover:text-[#F4F0E6] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Log Observation
                </button>
              )}
            </div>

            {criterion.observations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {criterion.observations.map((obs) => (
                  <Link
                    key={obs.id}
                    href={`/observations/${obs.id}`}
                    className="inline-flex max-w-full items-center gap-1.5 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-2 py-1 text-[11.5px] transition-colors hover:border-[#0D213D] hover:bg-[#EFE5C8]/65"
                  >
                    <SeverityBadge
                      severity={obs.severity}
                      className="px-1.5 py-0 text-[9.5px]"
                    />
                    {obs.program && (
                      <span className="rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#284436]">
                        {obs.program.code}
                      </span>
                    )}
                    {obs.carriedFromObservationId && (
                      <span className="rounded border border-[#B8860B]/40 bg-[#EFE5C8] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#7A5907]">
                        Carried Forward
                      </span>
                    )}
                    <span className="truncate font-medium text-[#182230]">
                      {obs.title}
                    </span>
                    <ObservationStatusBadge
                      status={obs.status}
                      className="px-1.5 py-0 text-[9.5px]"
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Evidence Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-md rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <div>
                <h3 className="font-serif text-[18px] font-semibold text-[#182230]">
                  Upload Evidence — {criterion.code}
                </h3>
                <p className="text-[11.5px] text-[#4F5B6B]">
                  Allowed: PDF, PNG, JPG, JPEG, DOCX (max 5 MB)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4 p-5">
              {fileError && (
                <div className="rounded border border-[#A63232]/40 bg-[#F0DADA] px-3 py-2 text-[12px] text-[#8B2626]">
                  {fileError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-[#182230]">
                  Evidence Document
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.docx"
                  onChange={handleFileChange}
                  className="w-full rounded border border-dashed border-[#B5AA95] bg-[#EFEAE0] px-3 py-2.5 text-[12.5px] text-[#182230] file:mr-3 file:rounded file:border-0 file:bg-[#0D213D] file:px-2.5 file:py-1 file:text-[11.5px] file:font-semibold file:text-[#F4F0E6]"
                />
                {file && (
                  <p className="mt-1 font-mono text-[11px] text-[#3E6250] tabular-nums">
                    Selected: {file.name} ({formatFileSize(file.size)})
                  </p>
                )}
              </div>

              {programs.length > 0 && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Target Degree Program
                  </label>
                  <select
                    value={evidenceProgramId}
                    onChange={(e) => setEvidenceProgramId(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  >
                    <option value="">Department-Wide</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Contextual Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Signed Fall 2026 moderation checklist for BSCS core courses"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] hover:bg-[#E2DACB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!file || uploadEvidenceMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#D4A017]" />
                  {uploadEvidenceMutation.isPending ? "Uploading..." : "Upload"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Observation Modal */}
      {obsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D213D]/60 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#A63232]" />
                <h3 className="font-serif text-[18px] font-semibold text-[#182230]">
                  Log Audit Observation — {criterion.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setObsOpen(false)}
                className="rounded p-1 text-[#4F5B6B] hover:bg-[#E2DACB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleObsSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-[12px] font-semibold text-[#182230]">
                  Severity Classification
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        val: ObservationSeverity.MAJOR_NC,
                        label: "Major NC",
                        active:
                          "border-[#A63232] bg-[#F0DADA] text-[#8B2626]",
                      },
                      {
                        val: ObservationSeverity.MINOR_NC,
                        label: "Minor NC",
                        active:
                          "border-[#9A5B13] bg-[#F3E6CC] text-[#7D490E]",
                      },
                      {
                        val: ObservationSeverity.OFI,
                        label: "OFI",
                        active:
                          "border-[#B8860B] bg-[#EFE5C8] text-[#7A5907]",
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setObsSeverity(item.val)}
                      className={cn(
                        "rounded border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer",
                        obsSeverity === item.val
                          ? item.active
                          : "border-[#CFC6B4] bg-[#EFEAE0] text-[#4F5B6B]"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {programs.length > 0 && (
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                    Target Degree Program
                  </label>
                  <select
                    value={obsProgramId}
                    onChange={(e) => setObsProgramId(e.target.value)}
                    className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                  >
                    <option value="">Department-Wide</option>
                    {programs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Observation Title
                </label>
                <input
                  type="text"
                  required
                  value={obsTitle}
                  onChange={(e) => setObsTitle(e.target.value)}
                  placeholder="e.g., Missing CLO-to-PLO attainment sheets in 4 core courses"
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                  Objective Finding Description
                </label>
                <textarea
                  rows={4}
                  required
                  value={obsDescription}
                  onChange={(e) => setObsDescription(e.target.value)}
                  placeholder="Document exact audit evidence gap, affected courses/records, and HEC requirement reference..."
                  className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#CFC6B4] pt-4">
                <button
                  type="button"
                  onClick={() => setObsOpen(false)}
                  className="rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3.5 py-2 text-[12.5px] font-semibold text-[#182230] hover:bg-[#E2DACB] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createObsMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded bg-[#0D213D] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D4A017]" />
                  {createObsMutation.isPending
                    ? "Logging..."
                    : "Log Observation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  );
}
