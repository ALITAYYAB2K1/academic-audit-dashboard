"use client";

import React from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ObservationStatus } from "@/types/api";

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
    // OPEN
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
    <section
      aria-label="Observation & CAP State Machine Flowchart"
      className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]"
    >
      {/* Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B4] bg-[#E2DACB]/60 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#4F5B6B]">
            CAP Governance State Machine
          </span>
          {revisionCount > 0 && (
            <span className="rounded border border-[#B8860B]/40 bg-[#EFE5C8] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#7A5907] tabular-nums">
              Rev #{revisionCount}
            </span>
          )}
        </div>
        {isOverdue && (
          <span className="rounded border border-[#A63232]/45 bg-[#F0DADA] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#8B2626]">
            CAP TARGET DATE OVERDUE
          </span>
        )}
      </div>

      {/* Horizontal Nodes + Curved Reopen Feedback Loop */}
      <div className="overflow-x-auto px-5 pb-4 pt-5">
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
                      "flex-1 rounded border p-3 transition-colors",
                      isReopenNode
                        ? "border-[1.5px] border-[#A63232] bg-[#F0DADA]/45"
                        : isActive
                        ? "border-[1.5px] border-[#B8860B] bg-[#EFE5C8]/65"
                        : isCompleted
                        ? "border-[#3E6250]/55 bg-[#DCE8E0]/55"
                        : "border-[#CFC6B4] bg-[#EFEAE0]/70"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={cn(
                          "font-mono text-[10.5px] font-semibold tabular-nums",
                          isReopenNode
                            ? "text-[#8B2626]"
                            : isActive
                            ? "text-[#7A5907]"
                            : isCompleted
                            ? "text-[#284436]"
                            : "text-[#4F5B6B]"
                        )}
                      >
                        STAGE {stage.step}
                      </span>

                      {isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#3E6250]" />
                      ) : isReopenNode ? (
                        <RotateCcw className="h-3.5 w-3.5 text-[#A63232]" />
                      ) : isActive ? (
                        <span className="h-2 w-2 rounded-full bg-[#B8860B]" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[#CFC6B4]" />
                      )}
                    </div>

                    <div className="mt-1.5 font-mono text-[12px] font-semibold tracking-[0.02em] text-[#182230]">
                      {stage.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#4F5B6B]">
                      {stage.sub}
                    </div>
                  </div>

                  {idx < stages.length - 1 && (
                    <div className="flex shrink-0 items-center px-1.5" aria-hidden="true">
                      <svg
                        width="28"
                        height="14"
                        viewBox="0 0 28 14"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <line
                          x1="0"
                          y1="7"
                          x2="22"
                          y2="7"
                          stroke={isCompleted ? "#3E6250" : "#B5AA95"}
                          strokeWidth="1.5"
                        />
                        <path
                          d="M20 3L27 7L20 11V3Z"
                          fill={isCompleted ? "#3E6250" : "#B5AA95"}
                        />
                      </svg>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Curved Feedback-Loop Arrow from Stage 03 (AUDITOR VERIFY) back to Stage 02 (CAP SUBMITTED) */}
          <div className="relative mt-1 h-12 w-full">
            <svg
              viewBox="0 0 800 48"
              preserveAspectRatio="none"
              className="h-full w-full overflow-visible"
              aria-hidden="true"
            >
              {/* Starts beneath Stage 03 (~62.5%) and curves back to Stage 02 (~37.5%) */}
              <path
                d="M 505 2 C 505 38, 295 38, 295 6"
                fill="none"
                stroke={isReopened ? "#A63232" : "#B5AA95"}
                strokeWidth={isReopened ? "1.75" : "1.5"}
                strokeDasharray={isReopened ? undefined : "4 3"}
              />
              <polygon
                points="290,9 295,1 300,9"
                fill={isReopened ? "#A63232" : "#B5AA95"}
              />
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
              <span
                className={cn(
                  "rounded border px-2.5 py-0.5 font-mono text-[10.5px] font-medium",
                  isReopened
                    ? "border-[#A63232]/50 bg-[#F0DADA] text-[#8B2626]"
                    : "border-[#CFC6B4] bg-[#EFEAE0] text-[#4F5B6B]"
                )}
              >
                Reopen with Remarks (Auditor Rejection Loop)
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
