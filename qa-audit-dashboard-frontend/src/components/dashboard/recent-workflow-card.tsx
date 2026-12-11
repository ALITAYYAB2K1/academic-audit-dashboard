"use client";

import React from "react";
import { Clock } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { AuditLog } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

interface RecentWorkflowCardProps {
  logs: AuditLog[];
  isLoading?: boolean;
}

export function RecentWorkflowCard({
  logs,
  isLoading,
}: RecentWorkflowCardProps) {
  return (
    <GlassCard className="overflow-hidden animate-glass-enter">
      <div className="flex items-center justify-between border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-4">
        <div>
          <h2 className="font-serif text-[17px] font-semibold leading-snug text-[var(--ink-primary)]">
            Recent Workflow Transitions
          </h2>
          <p className="mt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
            Immutable audit trail across scoped campuses &amp; departments.
          </p>
        </div>
        <span className="rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-elevated)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)] tabular-nums">
          {logs.length} EVENTS
        </span>
      </div>

      <div className="p-5">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl skeleton-parchment" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-[var(--ink-secondary)]">
            No recent workflow events recorded yet.
          </p>
        ) : (
          <ol className="relative space-y-0">
            {logs.slice(0, 8).map((log, idx) => (
              <li
                key={log.id}
                className="relative flex items-start gap-3 pb-4 last:pb-0"
              >
                {idx < Math.min(logs.length, 8) - 1 && (
                  <span
                    className="absolute left-[6px] top-[16px] h-[calc(100%-10px)] w-[1.5px] bg-[var(--border-glass-strong)]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[var(--brand-sky)] bg-[var(--brand-gold-soft)]" />
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full border border-[var(--border-glass-strong)] bg-[var(--glass-recessed)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-primary)]">
                    {log.action.replace(/_/g, " ")}
                  </span>
                  <div className="mt-1 truncate text-[12.5px] font-semibold text-[var(--ink-primary)]">
                    {log.actor?.fullName ?? "System"}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                    <Clock className="h-2.5 w-2.5" />
                    {formatDateTime(log.createdAt)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </GlassCard>
  );
}
