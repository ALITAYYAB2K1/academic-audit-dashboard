"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { cn, formatShortDate } from "@/lib/utils";
import {
  Observation,
  ObservationSeverity,
  ObservationStatus,
} from "@/types/api";
import {
  ObservationStatusBadge,
  OverdueBadge,
  SeverityBadge,
} from "@/components/ui/status-badge";

type QueueFilter = "ALL" | "OVERDUE" | "ESCALATED" | "MAJOR_NC";

interface PriorityObservationsCardProps {
  observations: Observation[];
  isLoading?: boolean;
}

function getDaysOverdue(targetDate?: string | null): number | undefined {
  if (!targetDate) return undefined;
  const target = new Date(targetDate).getTime();
  if (Number.isNaN(target)) return undefined;
  const diff = Date.now() - target;
  if (diff <= 0) return undefined;
  return Math.max(1, Math.floor(diff / (24 * 60 * 60 * 1000)));
}

export function PriorityObservationsCard({
  observations,
  isLoading,
}: PriorityObservationsCardProps) {
  const [filter, setFilter] = useState<QueueFilter>("ALL");

  const counts = useMemo(() => {
    const overdue = observations.filter((o) => o.isOverdue).length;
    const escalated = observations.filter((o) => Boolean(o.cap?.escalatedAt)).length;
    const major = observations.filter(
      (o) => o.severity === ObservationSeverity.MAJOR_NC
    ).length;
    return { all: observations.length, overdue, escalated, major };
  }, [observations]);

  const filtered = useMemo(() => {
    const list = observations.filter((obs) => {
      if (filter === "OVERDUE") return obs.isOverdue;
      if (filter === "ESCALATED") return Boolean(obs.cap?.escalatedAt);
      if (filter === "MAJOR_NC")
        return obs.severity === ObservationSeverity.MAJOR_NC;
      return true;
    });

    // Sort overdue first, then Major NC, then open/reopened
    return [...list].sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      const sevWeight = {
        [ObservationSeverity.MAJOR_NC]: 0,
        [ObservationSeverity.MINOR_NC]: 1,
        [ObservationSeverity.OFI]: 2,
      };
      if (sevWeight[a.severity] !== sevWeight[b.severity]) {
        return sevWeight[a.severity] - sevWeight[b.severity];
      }
      if (
        a.status === ObservationStatus.VERIFIED_CLOSED &&
        b.status !== ObservationStatus.VERIFIED_CLOSED
      ) {
        return 1;
      }
      if (
        b.status === ObservationStatus.VERIFIED_CLOSED &&
        a.status !== ObservationStatus.VERIFIED_CLOSED
      ) {
        return -1;
      }
      return 0;
    });
  }, [observations, filter]);

  const tabs: { key: QueueFilter; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: counts.all },
    { key: "OVERDUE", label: "Overdue", count: counts.overdue },
    { key: "ESCALATED", label: "Escalated", count: counts.escalated },
    { key: "MAJOR_NC", label: "Major NC", count: counts.major },
  ];

  return (
    <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      {/* Header & Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3.5">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[#182230]">
            Priority Observations &amp; Overdue CAP Queue
          </h2>
          <p className="mt-0.5 text-[12px] text-[#4F5B6B]">
            Non-conformities prioritized by CAP deadline breach and severity.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#E2DACB] p-0.5">
          {tabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "flex items-center gap-1.5 rounded px-2.5 py-1 text-[11.5px] font-semibold transition-colors duration-150 cursor-pointer",
                  active
                    ? "bg-[#0D213D] text-[#F4F0E6]"
                    : "text-[#4F5B6B] hover:text-[#182230]"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "font-mono text-[10.5px] tabular-nums",
                    active ? "text-[#EFE5C8]" : "text-[#4F5B6B]"
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Body */}
      {isLoading ? (
        <div className="space-y-2.5 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-12 rounded border border-[#CFC6B4] parchment-skeleton"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <CheckCircle2 className="h-7 w-7 text-[#3E6250]" />
          <p className="mt-2 text-[13.5px] font-semibold text-[#182230]">
            {filter === "OVERDUE"
              ? "No overdue CAPs in this cycle"
              : filter === "MAJOR_NC"
              ? "No Major Non-Conformities recorded"
              : "No observations logged yet for this cycle"}
          </p>
          <p className="mt-1 text-[12px] text-[#4F5B6B]">
            All findings matching this filter are currently clear.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#CFC6B4] bg-[#E2DACB] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
                <th className="px-4 py-2.5">Dept / Code</th>
                <th className="px-4 py-2.5">Finding &amp; Severity</th>
                <th className="px-4 py-2.5">CAP Target</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CFC6B4] text-[12.5px]">
              {filtered.slice(0, 8).map((obs) => {
                const daysOverdue = obs.isOverdue
                  ? getDaysOverdue(obs.cap?.targetDate)
                  : undefined;

                return (
                  <tr
                    key={obs.id}
                    className={cn(
                      "transition-colors duration-150 hover:bg-[#EFEAE0]/80",
                      obs.isOverdue && "bg-[#F0DADA]/25"
                    )}
                  >
                    <td
                      className={cn(
                        "whitespace-nowrap px-4 py-3 align-top",
                        obs.isOverdue && "border-l-[3px] border-l-[#A63232]"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {obs.department.campus?.code && (
                          <span className="rounded border border-[#0D213D]/25 bg-[#0D213D] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#F4F0E6]">
                            {obs.department.campus.code}
                          </span>
                        )}
                        <span className="rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#0D213D]">
                          {obs.department.code}
                        </span>
                        <span className="font-mono text-[11px] text-[#4F5B6B] tabular-nums">
                          {obs.criterion.code}
                        </span>
                      </div>
                      {obs.program && (
                        <div className="mt-1">
                          <span className="rounded border border-[#3E6250]/35 bg-[#DCE8E0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#284436]">
                            {obs.program.code}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top">
                      <Link
                        href={`/observations/${obs.id}`}
                        className="font-semibold text-[#182230] hover:text-[#0D213D] hover:underline"
                      >
                        {obs.title}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <SeverityBadge severity={obs.severity} />
                        {obs.isOverdue && (
                          <OverdueBadge daysOverdue={daysOverdue} />
                        )}
                        {obs.cap?.escalatedAt && (
                          <span className="rounded border border-[#A63232] bg-[#A63232] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase text-[#F4F0E6]">
                            ESCALATED
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-[11.5px] tabular-nums">
                      {obs.cap ? (
                        <div>
                          <div
                            className={cn(
                              "font-medium",
                              obs.isOverdue ? "text-[#A63232]" : "text-[#182230]"
                            )}
                          >
                            {formatShortDate(obs.cap.targetDate)}
                          </div>
                          <div className="mt-0.5 max-w-[130px] truncate font-sans text-[11px] text-[#4F5B6B]">
                            {obs.cap.responsiblePerson}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#4F5B6B]">Awaiting CAP</span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top">
                      <ObservationStatusBadge status={obs.status} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                      <Link
                        href={`/observations/${obs.id}`}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#0D213D] hover:text-[#B8860B]"
                      >
                        Inspect
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer */}
      {observations.length > 0 && (
        <div className="flex items-center justify-between border-t border-[#CFC6B4] bg-[#E2DACB]/45 px-5 py-2.5 text-[12px]">
          <span className="font-mono text-[11px] text-[#4F5B6B] tabular-nums">
            Showing {Math.min(filtered.length, 8)} of {filtered.length} matching findings
          </span>
          <Link
            href="/observations"
            className="inline-flex items-center gap-1 font-semibold text-[#0D213D] hover:text-[#B8860B]"
          >
            View All Observations
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </section>
  );
}
