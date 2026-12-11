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

  // CAP submission form state
  const [rootCause, setRootCause] = useState("");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [responsiblePerson, setResponsiblePerson] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [prefilledId, setPrefilledId] = useState<string | null>(null);

  // Auditor verification state
  const [verificationRemarks, setVerificationRemarks] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // CAP Proof of Remediation Upload state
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

  // Prefill CAP form once when revising a reopened CAP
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
      toast.success("Corrective Action Plan submitted for auditor verification.");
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
      {/* Top Integrated Header */}
      <header className="border-b border-[#CFC6B4] bg-[#E8E2D5] px-5 py-4 lg:px-6">
        <Link
          href="/observations"
          className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#4F5B6B] hover:text-[#0D213D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Observations
        </Link>

        {obs ? (
          <div className="mt-2">
            <h1 className="font-serif text-[23px] font-semibold leading-snug text-[#182230]">
              {obs.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <SeverityBadge severity={obs.severity} />
              <ObservationStatusBadge status={obs.status} />
              {obs.isOverdue && <OverdueBadge />}
              <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0D213D]">
                {obs.criterion.code}
              </span>
              {obs.department.campus?.code && (
                <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-2 py-0.5 font-mono text-[11px] font-medium text-[#F4F0E6]">
                  {obs.department.campus.code}
                </span>
              )}
              <span className="rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#182230]">
                {obs.department.code} · {obs.department.name}
              </span>
              {obs.program && (
                <span className="rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#284436]">
                  {obs.program.code} · {obs.program.name}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-2 h-8 w-96 rounded parchment-skeleton" />
        )}
      </header>

      <main className="flex-1 space-y-5 px-5 py-5 lg:px-6 lg:py-6">
        {isError ? (
          <div className="flex items-start gap-2.5 rounded-md border border-[#A63232]/45 bg-[#F0DADA] px-4 py-3.5 text-[13px] text-[#8B2626]">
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
            <div className="h-40 rounded-md border border-[#CFC6B4] parchment-skeleton" />
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(300px,1fr)]">
              <div className="h-80 rounded-md border border-[#CFC6B4] parchment-skeleton" />
              <div className="h-80 rounded-md border border-[#CFC6B4] parchment-skeleton" />
            </div>
          </div>
        ) : (
          <>
            {/* Interactive 4-Stage CAP State-Machine Flowchart */}
            <CapStateFlowchart
              status={obs.status}
              revisionCount={obs.cap?.revisionCount ?? 0}
              isOverdue={obs.isOverdue}
            />

            {/* Asymmetric 2-Column Body (65% Left / 35% Right) */}
            <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
              {/* Left Column (65%) */}
              <div className="min-w-0 space-y-5">
                {/* 1. Observation Details Card */}
                <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
                  <div className="border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3">
                    <h2 className="font-serif text-[17px] font-semibold text-[#182230]">
                      Observation Details
                    </h2>
                  </div>
                  <div className="space-y-4 p-5">
                    <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#182230]">
                      {obs.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11.5px] text-[#4F5B6B] tabular-nums">
                      <span>Logged by: {obs.auditor.fullName}</span>
                      <span>·</span>
                      <span>Recorded: {formatDateTime(obs.createdAt)}</span>
                    </div>

                    {/* Linked Criterion Card */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#CFC6B4] bg-[#E2DACB]/60 p-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded border border-[#CFC6B4] bg-[#F4F0E6] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0D213D]">
                            {obs.criterion.code}
                          </span>
                          <span className="text-[11px] font-semibold text-[#7A5907]">
                            {obs.criterion.category}
                          </span>
                        </div>
                        <div className="mt-1 text-[13px] font-semibold text-[#182230]">
                          {obs.criterion.title}
                        </div>
                      </div>
                      <Link
                        href={`/audit/${obs.cycleId}/${obs.departmentId}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#0D213D] bg-[#F4F0E6] px-3 py-1.5 text-[11.5px] font-semibold text-[#0D213D] transition-colors hover:bg-[#0D213D] hover:text-[#F4F0E6]"
                      >
                        Open Checklist
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </section>

                {/* 2. Corrective Action Plan (CAP) Card (Antique Brass Top Rule) */}
                <section className="rounded-md border border-[#CFC6B4] border-t-[3px] border-t-[#B8860B] bg-[#F4F0E6]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3">
                    <div>
                      <h2 className="font-serif text-[17px] font-semibold text-[#182230]">
                        Corrective Action Plan (CAP)
                      </h2>
                    </div>
                    {obs.cap && (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-[#4F5B6B] tabular-nums">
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
                          <div className="rounded border border-[#CFC6B4] bg-[#EFEAE0] p-3">
                            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                              Responsible Person
                            </div>
                            <div className="mt-1 text-[13px] font-semibold text-[#182230]">
                              {obs.cap.responsiblePerson}
                            </div>
                          </div>

                          <div
                            className={cn(
                              "rounded border p-3",
                              obs.isOverdue
                                ? "border-[#A63232]/50 bg-[#F0DADA]/65"
                                : "border-[#CFC6B4] bg-[#EFEAE0]"
                            )}
                          >
                            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                              Target Closure Date
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <span
                                className={cn(
                                  "font-mono text-[13px] font-semibold tabular-nums",
                                  obs.isOverdue
                                    ? "text-[#8B2626]"
                                    : "text-[#182230]"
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
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                            Root Cause Analysis
                          </div>
                          <div className="rounded border border-[#CFC6B4] bg-[#E2DACB]/75 p-3.5 text-[13px] leading-relaxed text-[#182230]">
                            {obs.cap.rootCause}
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                            Corrective &amp; Preventive Action
                          </div>
                          <div className="rounded border border-[#CFC6B4] bg-[#E2DACB]/75 p-3.5 text-[13px] leading-relaxed text-[#182230]">
                            {obs.cap.correctiveAction}
                          </div>
                        </div>

                        {obs.cap.verificationRemarks && (
                          <div
                            className={cn(
                              "rounded border p-3.5",
                              obs.status === ObservationStatus.VERIFIED_CLOSED
                                ? "border-[#3E6250]/40 bg-[#DCE8E0]/65 text-[#284436]"
                                : "border-[#A63232]/40 bg-[#F0DADA]/70 text-[#8B2626]"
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
                        <div className="border-t border-[#CFC6B4] pt-4">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                              Remediation Proof Vault ({capProofs.length})
                            </span>
                            {obs.severity === ObservationSeverity.MAJOR_NC && (
                              <span
                                className={cn(
                                  "rounded border px-2 py-0.5 font-mono text-[10px] font-semibold",
                                  capProofs.length > 0
                                    ? "border-[#3E6250]/40 bg-[#DCE8E0] text-[#284436]"
                                    : "border-[#A63232]/40 bg-[#F0DADA] text-[#8B2626]"
                                )}
                              >
                                {capProofs.length > 0
                                  ? "MAJOR NC PROOF ATTACHED"
                                  : "PROOF REQUIRED FOR CLOSURE"}
                              </span>
                            )}
                          </div>

                          {capProofs.length === 0 ? (
                            <div className="rounded border border-dashed border-[#CFC6B4] bg-[#EFEAE0]/60 px-3.5 py-3 text-[12px] text-[#4F5B6B]">
                              No remediation proof files uploaded yet.
                              {obs.severity === ObservationSeverity.MAJOR_NC && (
                                <span className="ml-1 font-semibold text-[#8B2626]">
                                  At least one remediation proof document is required before an Auditor can close a Major NC.
                                </span>
                              )}
                            </div>
                          ) : (
                            <ul className="space-y-2">
                              {capProofs.map((ev) => (
                                <li
                                  key={ev.id}
                                  className="flex items-center justify-between gap-2 rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#0D213D]" />
                                      <span className="truncate text-[12.5px] font-semibold text-[#182230]">
                                        {ev.fileName}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                                      {formatFileSize(ev.sizeBytes)}
                                      {ev.uploadedBy
                                        ? ` · ${ev.uploadedBy.fullName}`
                                        : ""}
                                      {ev.notes ? ` · ${ev.notes}` : ""}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDownloadCapProof(
                                        ev.id,
                                        ev.fileName
                                      )
                                    }
                                    className="inline-flex shrink-0 items-center gap-1 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2.5 py-1 text-[11px] font-semibold text-[#0D213D] hover:border-[#0D213D] hover:bg-[#0D213D] hover:text-[#F4F0E6] cursor-pointer"
                                  >
                                    <Download className="h-3 w-3" />
                                    Download
                                  </button>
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
                              className="mt-3 space-y-2.5 rounded border border-dashed border-[#0D213D]/50 bg-[#EFEAE0]/75 p-3.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[12px] font-semibold text-[#0D213D]">
                                  Upload Remediation Proof File
                                </span>
                                <span className="font-mono text-[10px] text-[#4F5B6B]">
                                  PDF / Image / DOCX · Max 5 MB
                                </span>
                              </div>
                              {proofError && (
                                <div className="rounded border border-[#A63232]/40 bg-[#F0DADA] px-2.5 py-1.5 text-[11.5px] text-[#8B2626]">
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
                                className="w-full rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2.5 py-1.5 text-[12px] file:mr-2.5 file:rounded file:border-0 file:bg-[#0D213D] file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#F4F0E6]"
                              />
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={proofNotes}
                                  onChange={(e) => setProofNotes(e.target.value)}
                                  placeholder="Proof notes (optional)..."
                                  className="min-w-0 flex-1 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2.5 py-1.5 text-[12px]"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    !proofFile ||
                                    uploadCapProofMutation.isPending
                                  }
                                  className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[#0D213D] px-3 py-1.5 text-[12px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                                >
                                  <Upload className="h-3.5 w-3.5 text-[#D4A017]" />
                                  {uploadCapProofMutation.isPending
                                    ? "Uploading..."
                                    : "Upload Proof"}
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      </>
                    ) : (
                      !canSubmitCap && (
                        <div className="rounded border border-dashed border-[#CFC6B4] bg-[#EFEAE0]/70 px-4 py-6 text-center text-[13px] text-[#4F5B6B]">
                          Awaiting Corrective Action Plan submission from{" "}
                          <span className="font-semibold text-[#182230]">
                            {obs.department.name}
                          </span>{" "}
                          Focal Person.
                        </div>
                      )
                    )}

                    {/* Inline CAP Submission / Resubmission Form for Dept Focal Person */}
                    {canSubmitCap && (
                      <form
                        onSubmit={handleCapSubmit}
                        className={cn(
                          "space-y-4",
                          obs.cap && "border-t border-[#CFC6B4] pt-5"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-[16px] font-semibold text-[#0D213D]">
                            {obs.status === ObservationStatus.REOPENED
                              ? "Revise & Resubmit CAP"
                              : "Submit Corrective Action Plan"}
                          </h3>
                          <span className="font-mono text-[10.5px] text-[#7A5907]">
                            FOCAL PERSON ACTION
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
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
                              className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                              Target Closure Date
                            </label>
                            <input
                              type="date"
                              required
                              value={targetDate}
                              onChange={(e) => setTargetDate(e.target.value)}
                              className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 font-mono text-[12.5px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
                            Root Cause Analysis
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={rootCause}
                            onChange={(e) => setRootCause(e.target.value)}
                            placeholder="Explain the underlying systemic cause of this non-conformity..."
                            className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[12px] font-semibold text-[#182230]">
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
                            className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={submitCapMutation.isPending}
                            className="inline-flex items-center gap-2 rounded bg-[#0D213D] px-4 py-2 text-[13px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
                          >
                            <Send className="h-3.5 w-3.5 text-[#D4A017]" />
                            {submitCapMutation.isPending
                              ? "Submitting..."
                              : obs.status === ObservationStatus.REOPENED
                              ? "Revise & Resubmit CAP"
                              : "Submit CAP for Verification"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </section>

                {/* 3. Auditor Verification Gate Card */}
                {canVerifyCap && (
                  <section className="rounded-md border border-[#0D213D] bg-[#F4F0E6]">
                    <div className="flex items-center justify-between bg-[#0D213D] px-5 py-3 text-[#F4F0E6]">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#D4A017]" />
                        <h2 className="font-serif text-[17px] font-semibold">
                          Auditor Verification Gate
                        </h2>
                      </div>
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#EFE5C8]">
                        DECISION REQUIRED
                      </span>
                    </div>

                    <div className="space-y-4 p-5">
                      {majorNcNeedsProof && (
                        <div className="flex items-start gap-2.5 rounded border border-[#A63232]/45 bg-[#F0DADA] px-3.5 py-2.5 text-[12.5px] text-[#8B2626]">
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
                        <div className="rounded border border-[#A63232]/45 bg-[#F0DADA] px-3.5 py-2 text-[12.5px] text-[#8B2626]">
                          {verifyError}
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="verify-remarks"
                          className="mb-1.5 block text-[12px] font-semibold text-[#182230]"
                        >
                          Verification Remarks{" "}
                          <span className="font-normal text-[#4F5B6B]">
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
                          className="w-full rounded border border-[#CFC6B4] bg-[#EFEAE0] px-3 py-2 text-[13px] text-[#182230] focus:border-[#0D213D] focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <button
                          type="button"
                          disabled={verifyCapMutation.isPending}
                          onClick={() => handleVerify("REOPEN")}
                          className="inline-flex items-center gap-1.5 rounded border-[1.5px] border-[#A63232] bg-[#F0DADA]/55 px-4 py-2 text-[12.5px] font-semibold text-[#8B2626] transition-colors hover:bg-[#A63232] hover:text-[#F4F0E6] disabled:opacity-55 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reject &amp; Reopen
                        </button>

                        <button
                          type="button"
                          disabled={
                            verifyCapMutation.isPending || majorNcNeedsProof
                          }
                          onClick={() => handleVerify("CLOSE")}
                          className="inline-flex items-center gap-1.5 rounded bg-[#3E6250] px-4 py-2 text-[12.5px] font-semibold text-[#F4F0E6] transition-colors hover:bg-[#284436] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify &amp; Close Observation
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column (35%) */}
              <div className="min-w-0 space-y-5">
                {/* 1. Record Metadata Ledger Card */}
                <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
                  <div className="border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-4 py-3">
                    <h2 className="font-serif text-[16px] font-semibold text-[#182230]">
                      Record Metadata Ledger
                    </h2>
                  </div>
                  <dl className="divide-y divide-[#CFC6B4] px-4 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Audit Cycle</dt>
                      <dd className="text-right font-medium text-[#182230]">
                        {obs.cycle?.academicTerm ?? "—"}
                      </dd>
                    </div>
                    {obs.department.campus && (
                      <div className="flex items-center justify-between gap-2 py-2.5">
                        <dt className="text-[#4F5B6B]">Campus</dt>
                        <dd className="font-mono font-semibold text-[#0D213D]">
                          {obs.department.campus.code}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Department</dt>
                      <dd className="font-mono font-semibold text-[#0D213D]">
                        {obs.department.code}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Degree Program</dt>
                      <dd className="font-mono text-[11.5px] font-semibold text-[#284436]">
                        {obs.program ? obs.program.code : "Department-Wide"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Lead Auditor</dt>
                      <dd className="text-right font-medium text-[#182230]">
                        {obs.auditor.fullName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">CAP Status</dt>
                      <dd>
                        {obs.cap ? (
                          <CapStatusBadge status={obs.cap.status} />
                        ) : (
                          <span className="font-mono text-[11px] text-[#4F5B6B]">
                            NOT SUBMITTED
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Revisions</dt>
                      <dd className="font-mono font-medium text-[#182230] tabular-nums">
                        {obs.cap ? `Rev #${obs.cap.revisionCount}` : "0"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <dt className="text-[#4F5B6B]">Closed Date</dt>
                      <dd className="font-mono text-[11.5px] text-[#182230] tabular-nums">
                        {obs.closedAt ? formatFullDate(obs.closedAt) : "Open"}
                      </dd>
                    </div>
                    {obs.cap?.escalatedAt && (
                      <div className="flex items-center justify-between gap-2 py-2.5">
                        <dt className="text-[#4F5B6B]">Escalation</dt>
                        <dd className="rounded border border-[#A63232] bg-[#F0DADA] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#8B2626] tabular-nums">
                          Escalated {formatFullDate(obs.cap.escalatedAt)}
                        </dd>
                      </div>
                    )}
                    {obs.carriedFromObservationId && (
                      <div className="flex items-center justify-between gap-2 py-2.5">
                        <dt className="text-[#4F5B6B]">Carried From</dt>
                        <dd>
                          <Link
                            href={`/observations/${obs.carriedFromObservationId}`}
                            className="font-mono text-[11px] font-semibold text-[#0D213D] underline hover:text-[#B8860B]"
                          >
                            Prior Finding →
                          </Link>
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>

                {/* 2. Immutable Activity Audit Trail Card */}
                <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
                  <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-4 py-3">
                    <h2 className="font-serif text-[16px] font-semibold text-[#182230]">
                      Immutable Audit Trail
                    </h2>
                    <span className="font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                      {obs.auditLogs.length} events
                    </span>
                  </div>

                  <div className="p-4">
                    {obs.auditLogs.length === 0 ? (
                      <p className="text-[12px] text-[#4F5B6B]">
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
                                className="absolute left-[7px] top-[16px] h-[calc(100%-8px)] w-[1.5px] bg-[#CFC6B4]"
                                aria-hidden="true"
                              />
                            )}
                            <span className="relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 border-[#0D213D] bg-[#EFE5C8]" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D213D]">
                                  {formatActionLabel(log.action)}
                                </span>
                              </div>
                              <div className="mt-1 text-[12px] font-semibold text-[#182230]">
                                {log.actor?.fullName ?? "System"}
                                {log.actor?.role && (
                                  <span className="ml-1.5 font-normal text-[#4F5B6B]">
                                    ({getRoleLabel(log.actor.role)})
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1 font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
                                <Clock className="h-3 w-3" />
                                {formatDateTime(log.createdAt)}
                              </div>
                              {log.metadata &&
                                Object.keys(log.metadata).length > 0 && (
                                  <div className="mt-1.5 rounded border border-[#CFC6B4] bg-[#EFEAE0]/80 px-2.5 py-1.5 font-mono text-[10.5px] text-[#4F5B6B]">
                                    {Object.entries(log.metadata)
                                      .filter(
                                        ([k]) =>
                                          !k.endsWith("Id") && k !== "capId"
                                      )
                                      .slice(0, 3)
                                      .map(([k, v]) => (
                                        <div key={k} className="truncate">
                                          <span className="text-[#182230]">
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
                </section>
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
        <div className="min-h-screen bg-[#E8E2D5] p-6 space-y-5">
          <div className="h-10 w-80 rounded parchment-skeleton" />
          <div className="h-40 rounded-md border border-[#CFC6B4] parchment-skeleton" />
          <div className="h-72 rounded-md border border-[#CFC6B4] parchment-skeleton" />
        </div>
      }
    >
      <ObservationDetailContent />
    </Suspense>
  );
}
