"use client";

import React from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ObservationStatus } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

interface CapStateFlowchartProps {
  status: ObservationStatus;
  revisionCount: number;
  isOverdue?: boolean;
}

type StageVisual = "completed" | "active" | "reopened" | "upcoming";

export function CapStateFlowchart({
  status,
  revisionCount,
  isOverdue,
}: CapStateFlowchartProps) {
  const isReopened = status === ObservationStatus.REOPENED;

  const getStageState = (idx: number): StageVisual => {
    if (status === ObservationStatus.VERIFIED_CLOSED) {
      return "completed";
    }
    if (status === ObservationStatus.CAP_SUBMITTED) {
      if (idx < 2) return "completed";
      if (idx === 2) return "active";
      return "upcoming";
    }
    if (status === ObservationStatus.REOPENED) {
      if (idx === 0) return "completed";
      if (idx === 1) return "reopened";
      return "upcoming";
    }
    if (idx === 0) return "active";
    return "upcoming";
  };

  const stages = [
    {
      step: "01",
      key: "OPEN",
      label: "OPEN",
      sub: "Finding logged by auditor",
      state: getStageState(0),
    },
    {
      step: "02",
      key: "CAP_SUBMITTED",
      label: "CAP SUBMITTED",
      sub:
        revisionCount > 0
          ? `Revision #${revisionCount} submitted`
          : "Awaiting focal person CAP",
      state: getStageState(1),
    },
    {
      step: "03",
      key: "AUDITOR_VERIFY",
      label: "AUDITOR VERIFY",
      sub: "Effectiveness review gate",
      state: getStageState(2),
    },
    {
      step: "04",
      key: "VERIFIED_CLOSED",
      label: "VERIFIED CLOSED",
      sub: "Compliance closure signed",
      state: getStageState(3),
    },
  ];

  return (
    <GlassCard
      aria-label="Observation & CAP State Machine Flowchart"
      className="overflow-hidden animate-glass-enter"
    >
      {/* Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-secondary)]">
            CAP Governance State Machine
          </span>
          {revisionCount > 0 && (
            <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--brand-gold)] tabular-nums">
              Rev #{revisionCount}
            </span>
          )}
        </div>
        {isOverdue && (
          <span className="rounded-full border border-[color-mix(in_srgb,var(--status-danger)_42%,transparent)] bg-[var(--status-danger-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--status-danger)]">
            CAP TARGET DATE OVERDUE
          </span>
        )}
      </div>

      {/* Horizontal Nodes + Curved Reopen Feedback Loop */}
      <div className="overflow-x-auto px-5 pb-5 pt-5">
        <div className="min-w-[680px]">
          <div className="flex items-center">
            {stages.map((stage, idx) => {
              const isCompleted = stage.state === "completed";
              const isActive = stage.state === "active";
              const isReopenNode = stage.state === "reopened";

              return (
                <React.Fragment key={stage.key}>
                  <div
                    className={cn(
                      "flex-1 rounded-xl border p-3.5 transition-all duration-150",
                      isReopenNode
                        ? "border-[color-mix(in_srgb,var(--status-danger)_55%,transparent)] bg-[var(--status-danger-soft)] shadow-[var(--shadow-card)]"
                        : isActive
                        ? "border-[color-mix(in_srgb,var(--brand-gold)_55%,transparent)] bg-[var(--brand-gold-soft)] shadow-[var(--shadow-card)]"
                        : isCompleted
                        ? "border-[color-mix(in_srgb,var(--status-ok)_40%,transparent)] bg-[var(--status-ok-soft)] shadow-[var(--shadow-card)]"
                        : "border-[var(--border-glass)] bg-[var(--glass-recessed)]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          "font-mono text-[10.5px] font-semibold tabular-nums",
                          isReopenNode
                            ? "text-[var(--status-danger)]"
                            : isActive
                            ? "text-[var(--brand-gold)]"
                            : isCompleted
                            ? "text-[var(--status-ok)]"
                            : "text-[var(--ink-secondary)]"
                        )}
                      >
                        STAGE {stage.step}
                      </span>

                      {isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                      ) : isReopenNode ? (
                        <RotateCcw className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                      ) : isActive ? (
                        <span className="h-2 w-2 rounded-full bg-[var(--brand-gold)]" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[var(--border-glass-strong)]" />
                      )}
                    </div>

                    <div className="mt-1.5 font-mono text-[12px] font-semibold tracking-[0.02em] text-[var(--ink-primary)]">
                      {stage.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                      {stage.sub}
                    </div>
                  </div>

                  {idx < stages.length - 1 && (
                    <div
                      className="flex shrink-0 items-center px-1.5"
                      aria-hidden="true"
                    >
                      <svg
                        width="28"
                        height="16"
                        viewBox="0 0 28 16"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M1 8H22"
                          stroke={
                            isCompleted
                              ? "var(--status-ok)"
                              : "var(--border-glass-strong)"
                          }
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        <path
                          d="M19.5 3.75L26 8L19.5 12.25"
                          stroke={
                            isCompleted
                              ? "var(--status-ok)"
                              : "var(--border-glass-strong)"
                          }
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Smooth Curved SVG Bézier Feedback-Loop Arrow */}
          <div className="relative mt-1.5 h-13 w-full">
            <svg
              viewBox="0 0 800 52"
              preserveAspectRatio="none"
              className="h-full w-full overflow-visible"
              aria-hidden="true"
            >
              <path
                d="M 505 2 C 505 42, 295 42, 295 7"
                fill="none"
                stroke={
                  isReopened
                    ? "var(--status-danger)"
                    : "var(--border-glass-strong)"
                }
                strokeWidth={isReopened ? "1.8" : "1.5"}
                strokeDasharray={isReopened ? undefined : "5 4"}
              />
              <path
                d="M 289 12 L 295 3 L 301 12"
                fill="none"
                stroke={
                  isReopened
                    ? "var(--status-danger)"
                    : "var(--border-glass-strong)"
                }
                strokeWidth={isReopened ? "1.8" : "1.5"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
              <span
                className={cn(
                  "rounded-full border px-3 py-0.5 font-mono text-[10.5px] font-semibold",
                  isReopened
                    ? "border-[color-mix(in_srgb,var(--status-danger)_45%,transparent)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                    : "border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] text-[var(--ink-secondary)]"
                )}
              >
                Reopen with Remarks (Auditor Rejection Loop)
              </span>
            </div>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
