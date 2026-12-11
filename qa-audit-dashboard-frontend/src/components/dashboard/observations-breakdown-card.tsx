"use client";

import React from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DashboardSummary,
  ObservationSeverity,
  ObservationStatus,
} from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

interface ObservationsBreakdownCardProps {
  summary: DashboardSummary | null | undefined;
  isLoading?: boolean;
}

export function ObservationsBreakdownCard({
  summary,
  isLoading,
}: ObservationsBreakdownCardProps) {
  if (isLoading) {
    return (
      <GlassCard padded>
        <div className="h-5 w-48 rounded-lg skeleton-parchment" />
        <div className="mt-4 space-y-3">
          <div className="h-8 rounded-lg skeleton-parchment" />
          <div className="h-8 rounded-lg skeleton-parchment" />
          <div className="h-36 rounded-xl skeleton-parchment" />
        </div>
      </GlassCard>
    );
  }

  const bySeverity = summary?.observationsBySeverity;
  const byStatus = summary?.observationsByStatus;

  const majorCount = bySeverity?.[ObservationSeverity.MAJOR_NC] ?? 0;
  const minorCount = bySeverity?.[ObservationSeverity.MINOR_NC] ?? 0;
  const ofiCount = bySeverity?.[ObservationSeverity.OFI] ?? 0;
  const totalCount = majorCount + minorCount + ofiCount;
  const totalSeverity = Math.max(totalCount, 1);

  const severityRows = [
    {
      label: "Major NC",
      count: majorCount,
      pct: Math.round((majorCount / totalSeverity) * 100),
      barColor: "var(--status-danger)",
      textClass: "text-[var(--status-danger)]",
    },
    {
      label: "Minor NC",
      count: minorCount,
      pct: Math.round((minorCount / totalSeverity) * 100),
      barColor: "var(--status-warn)",
      textClass: "text-[var(--status-warn)]",
    },
    {
      label: "OFI",
      count: ofiCount,
      pct: Math.round((ofiCount / totalSeverity) * 100),
      barColor: "var(--brand-gold)",
      textClass: "text-[var(--brand-gold)]",
    },
  ];

  const statusChartData = [
    {
      name: "Open",
      count: byStatus?.[ObservationStatus.OPEN] ?? 0,
      fill: "var(--status-warn)",
    },
    {
      name: "CAP Sent",
      count: byStatus?.[ObservationStatus.CAP_SUBMITTED] ?? 0,
      fill: "var(--brand-gold)",
    },
    {
      name: "Reopened",
      count: byStatus?.[ObservationStatus.REOPENED] ?? 0,
      fill: "var(--status-danger)",
    },
    {
      name: "Closed",
      count: byStatus?.[ObservationStatus.VERIFIED_CLOSED] ?? 0,
      fill: "var(--status-ok)",
    },
  ];

  return (
    <GlassCard className="overflow-hidden animate-glass-enter">
      <div className="border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-4">
        <h2 className="font-serif text-[18px] font-semibold leading-snug text-[var(--ink-primary)]">
          Observations &amp; Workflow Pulse
        </h2>
        <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
          Severity distribution and live CAP governance stage counts.
        </p>
      </div>

      <div className="space-y-5 p-5">
        {/* Proportional Severity Meters */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
            <span>By Severity</span>
            <span className="font-mono tabular-nums">{totalCount} TOTAL</span>
          </div>

          <div className="space-y-3">
            {severityRows.map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {row.label}
                  </span>
                  <span
                    className={`font-mono text-[11.5px] font-semibold tabular-nums ${row.textClass}`}
                  >
                    {row.count} ({totalCount > 0 ? row.pct : 0}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--glass-recessed)]">
                  <div
                    style={{
                      width: `${totalCount > 0 ? row.pct : 0}%`,
                      backgroundColor: row.barColor,
                    }}
                    className="h-full rounded-full transition-all duration-200"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recharts Horizontal Workflow Stage Breakdown */}
        <div className="border-t border-[var(--border-glass)] pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
            <span>Workflow Stage Distribution</span>
            <span className="font-mono text-[10px]">LIVE COUNTS</span>
          </div>

          <div className="h-[168px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={statusChartData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                barSize={16}
              >
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{
                    fill: "var(--chart-axis)",
                    fontSize: 11,
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                  }}
                  axisLine={{ stroke: "var(--chart-grid)" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={74}
                  tick={{
                    fill: "var(--ink-primary)",
                    fontSize: 11.5,
                    fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--glass-hover)", opacity: 0.6 }}
                  contentStyle={{
                    backgroundColor: "var(--chart-tooltip-bg)",
                    borderColor: "var(--chart-tooltip-border)",
                    borderWidth: 1,
                    borderRadius: "10px",
                    boxShadow: "var(--shadow-elevated)",
                    color: "var(--ink-primary)",
                    fontSize: "12px",
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                  }}
                  labelStyle={{
                    color: "var(--brand-sky)",
                    fontWeight: 600,
                    marginBottom: "2px",
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {statusChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </GlassCard>
  );
}
