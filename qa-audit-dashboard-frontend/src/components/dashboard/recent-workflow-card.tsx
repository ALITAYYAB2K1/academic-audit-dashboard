"use client";

import React from "react";
import { Clock } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { AuditLog } from "@/types/api";

interface RecentWorkflowCardProps {
  logs: AuditLog[];
  isLoading?: boolean;
}

export function RecentWorkflowCard({
  logs,
  isLoading,
}: RecentWorkflowCardProps) {
  return (
    <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3.5">
        <div>
          <h2 className="font-serif text-[17px] font-semibold leading-snug text-[#182230]">
            Recent Workflow Transitions
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[#4F5B6B]">
            Immutable audit trail across scoped campuses &amp; departments.
          </p>
        </div>
        <span className="font-mono text-[10.5px] text-[#4F5B6B] tabular-nums">
          {logs.length} EVENTS
        </span>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 rounded parchment-skeleton" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-[#4F5B6B]">
            No recent workflow events recorded yet.
          </p>
        ) : (
          <ol className="relative space-y-0">
            {logs.slice(0, 8).map((log, idx) => (
              <li
                key={log.id}
                className="relative flex items-start gap-3 pb-3.5 last:pb-0"
              >
                {idx < Math.min(logs.length, 8) - 1 && (
                  <span
                    className="absolute left-[6px] top-[15px] h-[calc(100%-8px)] w-[1.5px] bg-[#CFC6B4]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#0D213D] bg-[#EFE5C8]" />
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded border border-[#CFC6B4] bg-[#E2DACB] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D213D]">
                    {log.action.replace(/_/g, " ")}
                  </span>
                  <div className="mt-0.5 truncate text-[12px] font-medium text-[#182230]">
                    {log.actor?.fullName ?? "System"}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-[#4F5B6B] tabular-nums">
                    <Clock className="h-2.5 w-2.5" />
                    {formatDateTime(log.createdAt)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
