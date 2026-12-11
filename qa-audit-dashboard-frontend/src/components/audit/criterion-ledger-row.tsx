"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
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
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { Modal } from "@/components/ui/modal";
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
    activeClass:
      "bg-[var(--status-ok)] text-[#FAF6EE] border-[var(--status-ok)] shadow-[var(--shadow-thumb)]",
  },
  {
    value: RatingValue.PARTIALLY_COMPLIANT,
    label: "Partial",
    activeClass:
      "bg-[var(--status-warn)] text-[#FAF6EE] border-[var(--status-warn)] shadow-[var(--shadow-thumb)]",
  },
  {
    value: RatingValue.NON_COMPLIANT,
    label: "Non-Comp",
    activeClass:
      "bg-[var(--status-danger)] text-[#FAF6EE] border-[var(--status-danger)] shadow-[var(--shadow-thumb)]",
  },
  {
    value: RatingValue.NA,
    label: "N.A.",
    activeClass:
      "bg-[var(--ink-secondary)] text-[#FAF6EE] border-[var(--ink-secondary)] shadow-[var(--shadow-thumb)]",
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
    : criterion.auditorRating ?? criterion.rating;

  const [selectedRating, setSelectedRating] = useState<RatingValue | "">(
    activeRatingSource?.rating ?? ""
  );
  const [remarks, setRemarks] = useState<string>(
    activeRatingSource?.remarks ?? ""
  );

  const [reviewingEvId, setReviewingEvId] = useState<string | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState("");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [evidenceProgramId, setEvidenceProgramId] = useState("");
  const [notes, setNotes] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);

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
    <GlassCard className="overflow-hidden animate-glass-enter">
      <div className="grid grid-cols-1 divide-y divide-[var(--border-glass)] lg:grid-cols-[28%_34%_38%] lg:divide-x lg:divide-y-0">
        {/* Column 1: Criterion Specification (28%) */}
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
              {criterion.code}
            </span>
            <WeightBadge weight={criterion.weight ?? 1} />
            <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_35%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--brand-gold)]">
              {criterion.category}
            </span>
          </div>
          <h3 className="mt-3 text-[14.5px] font-semibold leading-snug text-[var(--ink-primary)]">
            {criterion.title}
          </h3>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
            {criterion.description}
          </p>
        </div>

        {/* Column 2: Versioned Evidence Vault (34%) */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Versioned Evidence Vault ({criterion.evidences.length})
              </span>
            </div>

            {criterion.evidences.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-3 py-5 text-center text-[12px] text-[var(--ink-secondary)]">
                No evidence documents uploaded yet.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {criterion.evidences.map((ev) => (
                  <li
                    key={ev.id}
                    className="rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] p-3 shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
                          <span className="rounded-full bg-[var(--brand-navy)] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[#FAF6EE] tabular-nums">
                            v{ev.version ?? 1}
                          </span>
                          <span
                            className="truncate text-[12px] font-semibold text-[var(--ink-primary)]"
                            title={ev.fileName}
                          >
                            {ev.fileName}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                          <span>{formatFileSize(ev.sizeBytes)}</span>
                          <EvidenceReviewBadge
                            status={ev.reviewStatus}
                            className="px-2 py-0 text-[9.5px]"
                          />
                          {ev.program && (
                            <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2 py-0 font-mono text-[9.5px] font-semibold text-[var(--status-ok)]">
                              {ev.program.code}
                            </span>
                          )}
                        </div>
                        {ev.reviewRemarks && (
                          <p className="mt-1.5 rounded-lg border border-[color-mix(in_srgb,var(--status-danger)_30%,transparent)] bg-[var(--status-danger-soft)] px-2.5 py-1 text-[11px] text-[var(--status-danger)]">
                            Review: {ev.reviewRemarks}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => void handleDownload(ev.id, ev.fileName)}
                          title="Download evidence"
                          className="px-2"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        {canDeleteEvidence && (
                          <Button
                            variant="danger-outline"
                            size="xs"
                            disabled={deleteEvidenceMutation.isPending}
                            onClick={() => deleteEvidenceMutation.mutate(ev.id)}
                            title="Delete evidence"
                            className="px-2"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Inline Auditor Evidence Review Controls */}
                    {canReviewEvidence && (
                      <div className="mt-2.5 border-t border-[var(--border-glass)] pt-2">
                        {reviewingEvId === ev.id ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={reviewRemarks}
                              onChange={(e) => setReviewRemarks(e.target.value)}
                              placeholder="Specify required revision..."
                              className="tactile-input w-full px-2.5 py-1.5 text-[11.5px]"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => {
                                  setReviewingEvId(null);
                                  setReviewRemarks("");
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                variant="danger"
                                size="xs"
                                disabled={!reviewRemarks.trim()}
                                loading={reviewEvidenceMutation.isPending}
                                onClick={() =>
                                  reviewEvidenceMutation.mutate({
                                    evidenceId: ev.id,
                                    reviewStatus: "NEEDS_REVISION",
                                    reviewRemarksText: reviewRemarks,
                                  })
                                }
                              >
                                Send Revision Request
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              disabled={reviewEvidenceMutation.isPending}
                              onClick={() =>
                                reviewEvidenceMutation.mutate({
                                  evidenceId: ev.id,
                                  reviewStatus: "ACCEPTED",
                                })
                              }
                            >
                              <CheckCircle2 className="h-3 w-3 text-[var(--status-ok)]" />
                              Accept
                            </Button>
                            <Button
                              variant="danger-outline"
                              size="xs"
                              onClick={() => {
                                setReviewingEvId(ev.id);
                                setReviewRemarks(ev.reviewRemarks ?? "");
                              }}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Request Revision
                            </Button>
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
            <Button
              variant="secondary"
              size="md"
              onClick={() => setUploadOpen(true)}
              className="mt-3 w-full border-dashed"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Evidence / New Version
            </Button>
          )}
        </div>

        {/* Column 3: Dual Evaluation & Findings (38%) */}
        <div className="flex flex-col justify-between p-5">
          <div className="space-y-3">
            {/* Side-by-side Self-Assessment vs Auditor Verified */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="glass-recessed rounded-xl p-2.5">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  Dept Self-Assessment
                </div>
                <div className="mt-1.5">
                  {criterion.selfRating ? (
                    <RatingBadge rating={criterion.selfRating.rating} />
                  ) : (
                    <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                      NOT RATED
                    </span>
                  )}
                </div>
                {criterion.selfRating?.remarks && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-[var(--ink-secondary)]">
                    {criterion.selfRating.remarks}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] p-2.5 shadow-[var(--shadow-card)]">
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--brand-navy)] dark:text-[var(--brand-sky)]">
                  Auditor Verified
                </div>
                <div className="mt-1.5">
                  {criterion.auditorRating ?? criterion.rating ? (
                    <RatingBadge
                      rating={
                        (criterion.auditorRating ?? criterion.rating)!.rating
                      }
                    />
                  ) : (
                    <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                      PENDING
                    </span>
                  )}
                </div>
                {(criterion.auditorRating ?? criterion.rating)?.remarks && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-[var(--ink-primary)]">
                    {(criterion.auditorRating ?? criterion.rating)?.remarks}
                  </p>
                )}
              </div>
            </div>

            {(canScoreAndObserve || canSelfAssess) && (
              <div className="glass-recessed space-y-2.5 rounded-xl p-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-primary)]">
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
                          "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer",
                          active
                            ? opt.activeClass
                            : "border-[var(--border-glass)] bg-[var(--glass-elevated)] text-[var(--ink-primary)] hover:border-[var(--border-glass-strong)]"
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
                    className="tactile-input min-w-0 flex-1 px-2.5 py-1.5 text-[12px]"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!selectedRating}
                    loading={saveRatingMutation.isPending}
                    onClick={() => saveRatingMutation.mutate()}
                  >
                    <Check className="h-3.5 w-3.5 text-[#E2AE36]" />
                    {canSelfAssess ? "Save Self" : "Save Rating"}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Findings Bar */}
          <div className="mt-4 border-t border-[var(--border-glass)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                Linked Findings ({criterion.observations.length})
              </span>
              {canScoreAndObserve && (
                <Button
                  variant="danger-outline"
                  size="xs"
                  onClick={() => setObsOpen(true)}
                >
                  <Plus className="h-3 w-3" />
                  Log Observation
                </Button>
              )}
            </div>

            {criterion.observations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {criterion.observations.map((obs) => (
                  <Link
                    key={obs.id}
                    href={`/observations/${obs.id}`}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] px-2.5 py-1.5 text-[11.5px] shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-[var(--brand-sky)]"
                  >
                    <SeverityBadge
                      severity={obs.severity}
                      className="px-2 py-0 text-[9.5px]"
                    />
                    {obs.program && (
                      <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[var(--status-ok)]">
                        {obs.program.code}
                      </span>
                    )}
                    {obs.carriedFromObservationId && (
                      <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-1.5 py-0 font-mono text-[9.5px] font-semibold text-[var(--brand-gold)]">
                        Carried Forward
                      </span>
                    )}
                    <span className="truncate font-semibold text-[var(--ink-primary)]">
                      {obs.title}
                    </span>
                    <ObservationStatusBadge
                      status={obs.status}
                      className="px-2 py-0 text-[9.5px]"
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Evidence Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={`Upload Evidence — ${criterion.code}`}
        subtitle="Allowed: PDF, PNG, JPG, JPEG, DOCX (max 5 MB)"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          {fileError && (
            <div className="rounded-xl border border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] px-3 py-2 text-[12px] text-[var(--status-danger)]">
              {fileError}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Evidence Document
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.docx"
              onChange={handleFileChange}
              className="tactile-input w-full border-dashed px-3 py-2.5 text-[12.5px] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--brand-navy)] file:px-3 file:py-1 file:text-[11.5px] file:font-semibold file:text-[#FAF6EE]"
            />
            {file && (
              <p className="mt-1 font-mono text-[11px] text-[var(--status-ok)] tabular-nums">
                Selected: {file.name} ({formatFileSize(file.size)})
              </p>
            )}
          </div>

          {programs.length > 0 && (
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Target Degree Program
              </label>
              <select
                value={evidenceProgramId}
                onChange={(e) => setEvidenceProgramId(e.target.value)}
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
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
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Contextual Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Signed Fall 2026 moderation checklist for BS-CS core courses"
              className="tactile-input w-full px-3 py-2 text-[12.5px]"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!file}
              loading={uploadEvidenceMutation.isPending}
            >
              <Upload className="h-3.5 w-3.5 text-[#E2AE36]" />
              Upload
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Observation Modal */}
      <Modal
        open={obsOpen}
        onClose={() => setObsOpen(false)}
        title={`Log Audit Observation — ${criterion.code}`}
        subtitle={criterion.title}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleObsSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                Severity Classification
              </label>
              <select
                value={obsSeverity}
                onChange={(e) =>
                  setObsSeverity(e.target.value as ObservationSeverity)
                }
                className="tactile-input w-full px-3 py-2 text-[12.5px]"
              >
                <option value={ObservationSeverity.MAJOR_NC}>
                  Major NC (Proof Required to Close)
                </option>
                <option value={ObservationSeverity.MINOR_NC}>Minor NC</option>
                <option value={ObservationSeverity.OFI}>
                  Opportunity for Improvement (OFI)
                </option>
              </select>
            </div>

            {programs.length > 0 && (
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                  Target Degree Program
                </label>
                <select
                  value={obsProgramId}
                  onChange={(e) => setObsProgramId(e.target.value)}
                  className="tactile-input w-full px-3 py-2 text-[12.5px]"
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
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Observation Title
            </label>
            <input
              type="text"
              required
              value={obsTitle}
              onChange={(e) => setObsTitle(e.target.value)}
              placeholder="e.g., Missing CLO-to-PLO Attainment Mapping in BS-AI Core Courses"
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
              Detailed Evidence &amp; Finding Description
            </label>
            <textarea
              rows={3}
              required
              value={obsDescription}
              onChange={(e) => setObsDescription(e.target.value)}
              placeholder="Describe the objective evidence reviewed and the specific gap identified..."
              className="tactile-input w-full px-3 py-2 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-glass)] pt-4">
            <Button variant="secondary" onClick={() => setObsOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={createObsMutation.isPending}
            >
              Log Observation
            </Button>
          </div>
        </form>
      </Modal>
    </GlassCard>
  );
}
