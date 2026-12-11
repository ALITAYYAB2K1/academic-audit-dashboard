"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiDownloadBlob, apiRequest } from "@/lib/api";
import {
  cn,
  formatDateTime,
  formatFileSize,
  formatFullDate,
  getRoleLabel,
} from "@/lib/utils";
import {
  ObservationDetail,
  ObservationSeverity,
  ObservationStatus,
  UserRole,
} from "@/types/api";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { CapStateFlowchart } from "@/components/ui/cap-state-flowchart";
import {
  CapStatusBadge,
  ObservationStatusBadge,
  OverdueBadge,
  SeverityBadge,
} from "@/components/ui/status-badge";

function formatActionLabel(action: string): string {
  return action.replace(/_/g, " ");
}

function ObservationDetailContent() {
  const params = useParams<{ id: string }>();
  const observationId = params.id;
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const [rootCause, setRootCause] = useState("");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [responsiblePerson, setResponsiblePerson] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [prefilledId, setPrefilledId] = useState<string | null>(null);

  const [verificationRemarks, setVerificationRemarks] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofNotes, setProofNotes] = useState("");
  const [proofError, setProofError] = useState<string | null>(null);

  const {
    data: obs,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["observation-detail", observationId],
    queryFn: () =>
      apiRequest<ObservationDetail>(`/api/observations/${observationId}`),
    enabled: isAuthenticated && Boolean(observationId),
  });

  if (obs && obs.cap && prefilledId !== `${obs.id}-${obs.cap.revisionCount}`) {
    setPrefilledId(`${obs.id}-${obs.cap.revisionCount}`);
    setRootCause(obs.cap.rootCause);
    setCorrectiveAction(obs.cap.correctiveAction);
    setResponsiblePerson(obs.cap.responsiblePerson);
    setTargetDate(obs.cap.targetDate.slice(0, 10));
  }

  const invalidateAll = () => {
    void queryClient.invalidateQueries({
      queryKey: ["observation-detail", observationId],
    });
    void queryClient.invalidateQueries({ queryKey: ["observations"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
  };

  const submitCapMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/observations/${observationId}/cap`, {
        method: "POST",
        body: {
          rootCause: rootCause.trim(),
          correctiveAction: correctiveAction.trim(),
          responsiblePerson: responsiblePerson.trim(),
          targetDate: new Date(targetDate).toISOString(),
        },
      }),
    onSuccess: () => {
      toast.success(
        "Corrective Action Plan submitted for auditor verification."
      );
      invalidateAll();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to submit CAP."
      );
    },
  });

  const uploadCapProofMutation = useMutation({
    mutationFn: () => {
      if (!proofFile) throw new Error("Select a remediation proof file");
      const formData = new FormData();
      formData.append("file", proofFile);
      if (proofNotes.trim()) {
        formData.append("notes", proofNotes.trim());
      }
      return apiRequest(`/api/observations/${observationId}/cap/evidence`, {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: () => {
      toast.success("CAP remediation proof file uploaded.");
      setProofFile(null);
      setProofNotes("");
      setProofError(null);
      invalidateAll();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Failed to upload CAP remediation proof.";
      setProofError(msg);
      toast.error(msg);
    },
  });

  async function handleDownloadCapProof(evidenceId: string, fileName: string) {
    try {
      await apiDownloadBlob(
        `/api/observations/cap-evidence/${evidenceId}/download`,
        fileName
      );
      toast.success(`Downloaded ${fileName}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to download proof file."
      );
    }
  }

  const verifyCapMutation = useMutation({
    mutationFn: (decision: "CLOSE" | "REOPEN") =>
      apiRequest(`/api/observations/${observationId}/verify`, {
        method: "PATCH",
        body: {
          decision,
          remarks: verificationRemarks.trim() || undefined,
        },
      }),
    onSuccess: (_data, decision) => {
      toast.success(
        decision === "CLOSE"
          ? "Observation verified and closed."
          : "CAP rejected and observation reopened."
      );
      setVerificationRemarks("");
      setVerifyError(null);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to verify CAP."
      );
    },
  });

  function handleCapSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !rootCause.trim() ||
      !correctiveAction.trim() ||
      !responsiblePerson.trim() ||
      !targetDate
    ) {
      toast.error("All CAP fields are required.");
      return;
    }
    submitCapMutation.mutate();
  }

  function handleVerify(decision: "CLOSE" | "REOPEN") {
    setVerifyError(null);
    if (decision === "REOPEN" && !verificationRemarks.trim()) {
      setVerifyError(
        "Verification remarks are mandatory when rejecting and reopening a CAP."
      );
      return;
    }
    verifyCapMutation.mutate(decision);
  }

  const canSubmitCap =
    Boolean(obs) &&
    user?.role === UserRole.DEPT_FOCAL_PERSON &&
    user.departmentId === obs?.departmentId &&
    (obs?.status === ObservationStatus.OPEN ||
      obs?.status === ObservationStatus.REOPENED);

  const canUploadCapProof =
    Boolean(obs?.cap) &&
    user?.role === UserRole.DEPT_FOCAL_PERSON &&
    user.departmentId === obs?.departmentId &&
    (obs?.status === ObservationStatus.CAP_SUBMITTED ||
      obs?.status === ObservationStatus.REOPENED);

  const canVerifyCap =
    Boolean(obs) &&
    user?.role === UserRole.AUDITOR &&
    obs?.status === ObservationStatus.CAP_SUBMITTED;

  const capProofs = obs?.cap?.evidences ?? [];
  const majorNcNeedsProof =
    obs?.severity === ObservationSeverity.MAJOR_NC && capProofs.length === 0;

  return (
    <AppShell>
      <header className="border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-5 backdrop-blur-md lg:px-6">
        <Link
          href="/observations"
          className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Observations
        </Link>

        {obs ? (
          <div className="mt-2">
            <h1 className="font-serif text-[25px] font-semibold leading-snug text-[var(--ink-primary)]">
              {obs.title}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <SeverityBadge severity={obs.severity} />
              <ObservationStatusBadge status={obs.status} />
              {obs.isOverdue && <OverdueBadge />}
              <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                {obs.criterion.code}
              </span>
              {obs.department.campus?.code && (
                <span className="rounded-full bg-[var(--brand-navy)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#FAF6EE]">
                  {obs.department.campus.code}
                </span>
              )}
              <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                {obs.department.code} · {obs.department.name}
              </span>
              {obs.program && (
                <span className="rounded-full border border-[color-mix(in_srgb,var(--status-ok)_35%,transparent)] bg-[var(--status-ok-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--status-ok)]">
                  {obs.program.code} · {obs.program.name}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-2 h-8 w-96 rounded-xl skeleton-parchment" />
        )}
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {isError ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_srgb,var(--status-danger)_42%,transparent)] bg-[var(--status-danger-soft)] px-5 py-4 text-[13px] text-[var(--status-danger)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">Unable to load observation</div>
              <p className="mt-0.5 text-[12px]">
                {error instanceof Error ? error.message : "Record not found."}
              </p>
            </div>
          </div>
        ) : isLoading || !obs ? (
          <div className="space-y-5">
            <div className="h-44 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
              <div className="h-80 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
              <div className="h-80 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
            </div>
          </div>
        ) : (
          <>
            {/* Interactive 4-Stage CAP State-Machine SVG Flowchart */}
            <CapStateFlowchart
              status={obs.status}
              revisionCount={obs.cap?.revisionCount ?? 0}
              isOverdue={obs.isOverdue}
            />

            {/* Asymmetric 2-Column Body */}
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(320px,1fr)]">
              {/* Left Column */}
              <div className="min-w-0 space-y-5">
                {/* 1. Observation Details Card */}
                <GlassCard className="overflow-hidden">
                  <div className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3.5">
                    <h2 className="font-serif text-[17.5px] font-semibold text-[var(--ink-primary)]">
                      Observation Details
                    </h2>
                  </div>
                  <div className="space-y-4 p-5">
                    <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-[var(--ink-primary)]">
                      {obs.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
                      <span>Logged by: {obs.auditor.fullName}</span>
                      <span>·</span>
                      <span>Recorded: {formatDateTime(obs.createdAt)}</span>
                    </div>

                    <div className="glass-recessed flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                            {obs.criterion.code}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--brand-gold)]">
                            {obs.criterion.category}
                          </span>
                        </div>
                        <div className="mt-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
                          {obs.criterion.title}
                        </div>
                      </div>
                      <Link href={`/audit/${obs.cycleId}/${obs.departmentId}`}>
                        <Button variant="secondary" size="sm">
                          Open Checklist
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </GlassCard>

                {/* 2. Corrective Action Plan (CAP) Card */}
                <GlassCard className="overflow-hidden border-t-[3px] border-t-[var(--brand-gold)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3.5">
                    <h2 className="font-serif text-[17.5px] font-semibold text-[var(--ink-primary)]">
                      Corrective Action Plan (CAP)
                    </h2>
                    {obs.cap && (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                          Rev #{obs.cap.revisionCount}
                        </span>
                        <CapStatusBadge status={obs.cap.status} />
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 p-5">
                    {obs.cap ? (
                      <>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="glass-recessed rounded-xl p-3.5">
                            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                              Responsible Person
                            </div>
                            <div className="mt-1 text-[13px] font-semibold text-[var(--ink-primary)]">
                              {obs.cap.responsiblePerson}
                            </div>
                          </div>

                          <div
                            className={cn(
                              "rounded-xl border p-3.5",
                              obs.isOverdue
                                ? "border-[color-mix(in_srgb,var(--status-danger)_45%,transparent)] bg-[var(--status-danger-soft)]"
                                : "border-[var(--border-glass)] bg-[var(--glass-recessed)]"
                            )}
                          >
                            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                              Target Closure Date
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <span
                                className={cn(
                                  "font-mono text-[13px] font-semibold tabular-nums",
                                  obs.isOverdue
                                    ? "text-[var(--status-danger)]"
                                    : "text-[var(--ink-primary)]"
                                )}
                              >
                                {formatFullDate(obs.cap.targetDate)}
                              </span>
                              {obs.isOverdue && (
                                <OverdueBadge className="py-0 text-[9.5px]" />
                              )}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                            Root Cause Analysis
                          </div>
                          <div className="glass-recessed rounded-xl p-3.5 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                            {obs.cap.rootCause}
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                            Corrective &amp; Preventive Action
                          </div>
                          <div className="glass-recessed rounded-xl p-3.5 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                            {obs.cap.correctiveAction}
                          </div>
                        </div>

                        {obs.cap.verificationRemarks && (
                          <div
                            className={cn(
                              "rounded-xl border p-3.5",
                              obs.status === ObservationStatus.VERIFIED_CLOSED
                                ? "border-[color-mix(in_srgb,var(--status-ok)_40%,transparent)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]"
                                : "border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                            )}
                          >
                            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em]">
                              Auditor Verification Remarks
                              {obs.cap.verifiedBy
                                ? ` · ${obs.cap.verifiedBy.fullName}`
                                : ""}
                            </div>
                            <p className="mt-1 text-[13px] leading-relaxed">
                              {obs.cap.verificationRemarks}
                            </p>
                          </div>
                        )}

                        {/* Remediation Proof Vault (CapEvidence) */}
                        <div className="border-t border-[var(--border-glass)] pt-4">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                              Remediation Proof Vault ({capProofs.length})
                            </span>
                            {obs.severity === ObservationSeverity.MAJOR_NC && (
                              <span
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold",
                                  capProofs.length > 0
                                    ? "border-[color-mix(in_srgb,var(--status-ok)_40%,transparent)] bg-[var(--status-ok-soft)] text-[var(--status-ok)]"
                                    : "border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                                )}
                              >
                                {capProofs.length > 0
                                  ? "MAJOR NC PROOF ATTACHED"
                                  : "PROOF REQUIRED FOR CLOSURE"}
                              </span>
                            )}
                          </div>

                          {capProofs.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-4 py-3.5 text-[12px] text-[var(--ink-secondary)]">
                              No remediation proof files uploaded yet.
                              {obs.severity === ObservationSeverity.MAJOR_NC && (
                                <span className="ml-1 font-semibold text-[var(--status-danger)]">
                                  At least one remediation proof document is
                                  required before an Auditor can close a Major
                                  NC.
                                </span>
                              )}
                            </div>
                          ) : (
                            <ul className="space-y-2">
                              {capProofs.map((ev) => (
                                <li
                                  key={ev.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--glass-elevated)] px-3.5 py-2.5 shadow-[var(--shadow-card)]"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
                                      <span className="truncate text-[12.5px] font-semibold text-[var(--ink-primary)]">
                                        {ev.fileName}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                                      {formatFileSize(ev.sizeBytes)}
                                      {ev.uploadedBy
                                        ? ` · ${ev.uploadedBy.fullName}`
                                        : ""}
                                      {ev.notes ? ` · ${ev.notes}` : ""}
                                    </div>
                                  </div>
                                  <Button
                                    variant="secondary"
                                    size="xs"
                                    onClick={() =>
                                      void handleDownloadCapProof(
                                        ev.id,
                                        ev.fileName
                                      )
                                    }
                                  >
                                    <Download className="h-3 w-3" />
                                    Download
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}

                          {canUploadCapProof && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!proofFile) {
                                  setProofError(
                                    "Select a file (.pdf, .png, .jpg, .jpeg, .docx, <= 5 MB)."
                                  );
                                  return;
                                }
                                uploadCapProofMutation.mutate();
                              }}
                              className="mt-3 space-y-2.5 rounded-xl border border-dashed border-[var(--brand-sky)]/55 bg-[var(--glass-recessed)] p-4"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                                  Upload Remediation Proof File
                                </span>
                                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                                  PDF / Image / DOCX · Max 5 MB
                                </span>
                              </div>
                              {proofError && (
                                <div className="rounded-lg border border-[color-mix(in_srgb,var(--status-danger)_40%,transparent)] bg-[var(--status-danger-soft)] px-2.5 py-1.5 text-[11.5px] text-[var(--status-danger)]">
                                  {proofError}
                                </div>
                              )}
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.docx"
                                onChange={(e) => {
                                  setProofError(null);
                                  const f = e.target.files?.[0] ?? null;
                                  if (f && f.size > 5 * 1024 * 1024) {
                                    setProofFile(null);
                                    setProofError("File exceeds 5 MB limit.");
                                    return;
                                  }
                                  setProofFile(f);
                                }}
                                className="tactile-input w-full px-2.5 py-1.5 text-[12px] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[var(--brand-navy)] file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#FAF6EE]"
                              />
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={proofNotes}
                                  onChange={(e) =>
                                    setProofNotes(e.target.value)
                                  }
                                  placeholder="Proof notes (optional)..."
                                  className="tactile-input min-w-0 flex-1 px-2.5 py-1.5 text-[12px]"
                                />
                                <Button
                                  type="submit"
                                  variant="primary"
                                  size="sm"
                                  disabled={!proofFile}
                                  loading={uploadCapProofMutation.isPending}
                                >
                                  <Upload className="h-3.5 w-3.5 text-[#E2AE36]" />
                                  Upload Proof
                                </Button>
                              </div>
                            </form>
                          )}
                        </div>
                      </>
                    ) : (
                      !canSubmitCap && (
                        <div className="rounded-xl border border-dashed border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-4 py-6 text-center text-[13px] text-[var(--ink-secondary)]">
                          Awaiting Corrective Action Plan submission from{" "}
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {obs.department.name}
                          </span>{" "}
                          Focal Person.
                        </div>
                      )
                    )}

                    {/* Inline CAP Submission Form */}
                    {canSubmitCap && (
                      <form
                        onSubmit={handleCapSubmit}
                        className={cn(
                          "space-y-4",
                          obs.cap && "border-t border-[var(--border-glass)] pt-5"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-[16.5px] font-semibold text-[var(--ink-primary)]">
                            {obs.status === ObservationStatus.REOPENED
                              ? "Revise & Resubmit CAP"
                              : "Submit Corrective Action Plan"}
                          </h3>
                          <span className="rounded-full bg-[var(--brand-gold-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--brand-gold)]">
                            FOCAL PERSON ACTION
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                              Responsible Person
                            </label>
                            <input
                              type="text"
                              required
                              value={responsiblePerson}
                              onChange={(e) =>
                                setResponsiblePerson(e.target.value)
                              }
                              placeholder="e.g., Dr. Kamran Malik (Program Coord.)"
                              className="tactile-input w-full px-3 py-2 text-[13px]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                              Target Closure Date
                            </label>
                            <input
                              type="date"
                              required
                              value={targetDate}
                              onChange={(e) => setTargetDate(e.target.value)}
                              className="tactile-input w-full px-3 py-2 font-mono text-[12.5px]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                            Root Cause Analysis
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={rootCause}
                            onChange={(e) => setRootCause(e.target.value)}
                            placeholder="Explain the underlying systemic cause of this non-conformity..."
                            className="tactile-input w-full px-3 py-2 text-[13px]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[12px] font-semibold text-[var(--ink-primary)]">
                            Corrective Action &amp; Preventive Measure
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={correctiveAction}
                            onChange={(e) =>
                              setCorrectiveAction(e.target.value)
                            }
                            placeholder="Detail concrete remediation steps, artifacts to update, and verification proof..."
                            className="tactile-input w-full px-3 py-2 text-[13px]"
                          />
                        </div>

                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={submitCapMutation.isPending}
                          >
                            <Send className="h-3.5 w-3.5 text-[#E2AE36]" />
                            {obs.status === ObservationStatus.REOPENED
                              ? "Revise & Resubmit CAP"
                              : "Submit CAP for Verification"}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </GlassCard>

                {/* 3. Auditor Verification Gate Card */}
                {canVerifyCap && (
                  <GlassCard className="overflow-hidden border-[var(--brand-sky)]/45">
                    <div className="navy-glass-hero flex items-center justify-between rounded-none border-x-0 border-t-0 px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#E2AE36]" />
                        <h2 className="font-serif text-[17.5px] font-semibold text-[#FAF6EE]">
                          Auditor Verification Gate
                        </h2>
                      </div>
                      <span className="rounded-full border border-[#E2AE36]/40 bg-[#E2AE36]/18 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#F7DF9C]">
                        DECISION REQUIRED
                      </span>
                    </div>

                    <div className="space-y-4 p-5">
                      {majorNcNeedsProof && (
                        <div className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--status-danger)_42%,transparent)] bg-[var(--status-danger-soft)] px-4 py-3 text-[12.5px] text-[var(--status-danger)]">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            <strong>Major NC Closure Blocked:</strong> At least
                            one remediation proof document must be uploaded to
                            the CAP before this observation can be verified and
                            closed. You may still Reject &amp; Reopen with
                            remarks.
                          </span>
                        </div>
                      )}

                      {verifyError && (
                        <div className="rounded-xl border border-[color-mix(in_srgb,var(--status-danger)_42%,transparent)] bg-[var(--status-danger-soft)] px-3.5 py-2 text-[12.5px] text-[var(--status-danger)]">
                          {verifyError}
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="verify-remarks"
                          className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-primary)]"
                        >
                          Verification Remarks{" "}
                          <span className="font-normal text-[var(--ink-secondary)]">
                            (required if rejecting &amp; reopening)
                          </span>
                        </label>
                        <textarea
                          id="verify-remarks"
                          rows={3}
                          value={verificationRemarks}
                          onChange={(e) => {
                            setVerificationRemarks(e.target.value);
                            setVerifyError(null);
                          }}
                          placeholder="Confirm evidence reviewed or state exact deficiencies required for resubmission..."
                          className="tactile-input w-full px-3 py-2 text-[13px]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <Button
                          variant="danger-outline"
                          size="md"
                          disabled={verifyCapMutation.isPending}
                          onClick={() => handleVerify("REOPEN")}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reject &amp; Reopen
                        </Button>

                        <Button
                          variant="primary"
                          size="md"
                          disabled={
                            verifyCapMutation.isPending || majorNcNeedsProof
                          }
                          loading={verifyCapMutation.isPending}
                          onClick={() => handleVerify("CLOSE")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#46B58B]" />
                          Verify &amp; Close Observation
                        </Button>
                      </div>
                    </div>
                  </GlassCard>
                )}
              </div>

              {/* Right Column */}
              <div className="min-w-0 space-y-5">
                {/* 1. Record Metadata Ledger Card */}
                <GlassCard className="overflow-hidden">
                  <div className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3.5">
                    <h2 className="font-serif text-[16.5px] font-semibold text-[var(--ink-primary)]">
                      Record Metadata Ledger
                    </h2>
                  </div>
                  <dl className="divide-y divide-[var(--border-glass)] px-5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        Audit Cycle
                      </dt>
                      <dd className="text-right font-semibold text-[var(--ink-primary)]">
                        {obs.cycle?.academicTerm ?? "—"}
                      </dd>
                    </div>
                    {obs.department.campus && (
                      <div className="flex items-center justify-between gap-2 py-3">
                        <dt className="text-[var(--ink-secondary)]">Campus</dt>
                        <dd className="font-mono font-semibold text-[var(--ink-primary)]">
                          {obs.department.campus.code}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        Department
                      </dt>
                      <dd className="font-mono font-semibold text-[var(--ink-primary)]">
                        {obs.department.code}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        Degree Program
                      </dt>
                      <dd className="font-mono text-[11.5px] font-semibold text-[var(--status-ok)]">
                        {obs.program ? obs.program.code : "Department-Wide"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        Lead Auditor
                      </dt>
                      <dd className="text-right font-semibold text-[var(--ink-primary)]">
                        {obs.auditor.fullName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        CAP Status
                      </dt>
                      <dd>
                        {obs.cap ? (
                          <CapStatusBadge status={obs.cap.status} />
                        ) : (
                          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                            NOT SUBMITTED
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">Revisions</dt>
                      <dd className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                        {obs.cap ? `Rev #${obs.cap.revisionCount}` : "0"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-3">
                      <dt className="text-[var(--ink-secondary)]">
                        Closed Date
                      </dt>
                      <dd className="font-mono text-[11.5px] text-[var(--ink-primary)] tabular-nums">
                        {obs.closedAt ? formatFullDate(obs.closedAt) : "Open"}
                      </dd>
                    </div>
                    {obs.cap?.escalatedAt && (
                      <div className="flex items-center justify-between gap-2 py-3">
                        <dt className="text-[var(--ink-secondary)]">
                          Escalation
                        </dt>
                        <dd className="rounded-full bg-[var(--status-danger-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--status-danger)] tabular-nums">
                          Escalated {formatFullDate(obs.cap.escalatedAt)}
                        </dd>
                      </div>
                    )}
                    {obs.carriedFromObservationId && (
                      <div className="flex items-center justify-between gap-2 py-3">
                        <dt className="text-[var(--ink-secondary)]">
                          Carried From
                        </dt>
                        <dd>
                          <Link
                            href={`/observations/${obs.carriedFromObservationId}`}
                            className="font-mono text-[11px] font-semibold text-[var(--brand-sky)] underline hover:text-[var(--brand-gold)]"
                          >
                            Prior Finding →
                          </Link>
                        </dd>
                      </div>
                    )}
                  </dl>
                </GlassCard>

                {/* 2. Immutable Activity Audit Trail Card */}
                <GlassCard className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3.5">
                    <h2 className="font-serif text-[16.5px] font-semibold text-[var(--ink-primary)]">
                      Immutable Audit Trail
                    </h2>
                    <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                      {obs.auditLogs.length} events
                    </span>
                  </div>

                  <div className="p-5">
                    {obs.auditLogs.length === 0 ? (
                      <p className="text-[12px] text-[var(--ink-secondary)]">
                        No activity log entries recorded.
                      </p>
                    ) : (
                      <ol className="relative space-y-0">
                        {obs.auditLogs.map((log, idx) => (
                          <li
                            key={log.id}
                            className="relative flex items-start gap-3 pb-4 last:pb-0"
                          >
                            {idx < obs.auditLogs.length - 1 && (
                              <span
                                className="absolute left-[7px] top-[16px] h-[calc(100%-8px)] w-[1.5px] bg-[var(--border-glass-strong)]"
                                aria-hidden="true"
                              />
                            )}
                            <span className="relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-[var(--brand-sky)] bg-[var(--brand-gold-soft)]" />
                            <div className="min-w-0 flex-1">
                              <span className="inline-block rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-primary)]">
                                {formatActionLabel(log.action)}
                              </span>
                              <div className="mt-1 text-[12px] font-semibold text-[var(--ink-primary)]">
                                {log.actor?.fullName ?? "System"}
                                {log.actor?.role && (
                                  <span className="ml-1.5 font-normal text-[var(--ink-secondary)]">
                                    ({getRoleLabel(log.actor.role)})
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1 font-mono text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                                <Clock className="h-3 w-3" />
                                {formatDateTime(log.createdAt)}
                              </div>
                              {log.metadata &&
                                Object.keys(log.metadata).length > 0 && (
                                  <div className="glass-recessed mt-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] text-[var(--ink-secondary)]">
                                    {Object.entries(log.metadata)
                                      .filter(
                                        ([k]) =>
                                          !k.endsWith("Id") && k !== "capId"
                                      )
                                      .slice(0, 3)
                                      .map(([k, v]) => (
                                        <div key={k} className="truncate">
                                          <span className="font-semibold text-[var(--ink-primary)]">
                                            {k}:
                                          </span>{" "}
                                          {String(v)}
                                        </div>
                                      ))}
                                  </div>
                                )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </GlassCard>
              </div>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}

export default function ObservationDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen space-y-5 p-6">
          <div className="h-10 w-80 rounded-xl skeleton-parchment" />
          <div className="h-44 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
          <div className="h-72 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
        </div>
      }
    >
      <ObservationDetailContent />
    </Suspense>
  );
}
