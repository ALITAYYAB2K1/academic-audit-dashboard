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
      <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-5">
        <div className="h-5 w-48 rounded parchment-skeleton" />
        <div className="mt-4 space-y-3">
          <div className="h-8 rounded parchment-skeleton" />
          <div className="h-8 rounded parchment-skeleton" />
          <div className="h-36 rounded parchment-skeleton" />
        </div>
      </section>
    );
  }

  const bySeverity = summary?.observationsBySeverity;
  const byStatus = summary?.observationsByStatus;

  const majorCount = bySeverity?.[ObservationSeverity.MAJOR_NC] ?? 0;
  const minorCount = bySeverity?.[ObservationSeverity.MINOR_NC] ?? 0;
  const ofiCount = bySeverity?.[ObservationSeverity.OFI] ?? 0;
  const totalSeverity = Math.max(majorCount + minorCount + ofiCount, 1);

  const severityRows = [
    {
      label: "Major NC",
      count: majorCount,
      pct: Math.round((majorCount / totalSeverity) * 100),
      barColor: "#A63232",
      textClass: "text-[#A63232]",
    },
    {
      label: "Minor NC",
      count: minorCount,
      pct: Math.round((minorCount / totalSeverity) * 100),
      barColor: "#9A5B13",
      textClass: "text-[#9A5B13]",
    },
    {
      label: "OFI",
      count: ofiCount,
      pct: Math.round((ofiCount / totalSeverity) * 100),
      barColor: "#B8860B",
      textClass: "text-[#7A5907]",
    },
  ];

  const statusChartData = [
    {
      name: "Open",
      count: byStatus?.[ObservationStatus.OPEN] ?? 0,
      fill: "#9A5B13",
    },
    {
      name: "CAP Sent",
      count: byStatus?.[ObservationStatus.CAP_SUBMITTED] ?? 0,
      fill: "#B8860B",
    },
    {
      name: "Reopened",
      count: byStatus?.[ObservationStatus.REOPENED] ?? 0,
      fill: "#A63232",
    },
    {
      name: "Closed",
      count: byStatus?.[ObservationStatus.VERIFIED_CLOSED] ?? 0,
      fill: "#3E6250",
    },
  ];

  return (
    <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      <div className="border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3.5">
        <h2 className="font-serif text-[18px] font-semibold leading-snug text-[#182230]">
          Observations &amp; Workflow Pulse
        </h2>
        <p className="mt-0.5 text-[12px] text-[#4F5B6B]">
          Severity distribution and live CAP governance stage counts.
        </p>
      </div>

      <div className="space-y-5 p-5">
        {/* Proportional Severity Meters */}
        <div>
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
            <span>By Severity</span>
            <span className="font-mono tabular-nums">
              {majorCount + minorCount + ofiCount} TOTAL
            </span>
          </div>

          <div className="space-y-2.5">
            {severityRows.map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="font-medium text-[#182230]">{row.label}</span>
                  <span
                    className={`font-mono text-[11.5px] font-medium tabular-nums ${row.textClass}`}
                  >
                    {row.count} ({majorCount + minorCount + ofiCount > 0 ? row.pct : 0}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded bg-[#E2DACB]">
                  <div
                    style={{
                      width: `${majorCount + minorCount + ofiCount > 0 ? row.pct : 0}%`,
                      backgroundColor: row.barColor,
                    }}
                    className="h-full transition-all duration-200"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recharts Horizontal Workflow Stage Breakdown */}
        <div className="border-t border-[#CFC6B4] pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5B6B]">
            <span>Workflow Stage Distribution</span>
            <span className="font-mono text-[10px]">LIVE COUNTS</span>
          </div>

          <div className="h-[164px] w-full">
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
                    fill: "#4F5B6B",
                    fontSize: 11,
                    fontFamily: "var(--font-ibm-plex-mono), monospace",
                  }}
                  axisLine={{ stroke: "#CFC6B4" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={72}
                  tick={{
                    fill: "#182230",
                    fontSize: 11.5,
                    fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#E2DACB", opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: "#F4F0E6",
                    borderColor: "#CFC6B4",
                    borderWidth: 1,
                    borderRadius: "4px",
                    boxShadow: "none",
                    color: "#182230",
                    fontSize: "12px",
                    fontFamily: "var(--font-ibm-plex-mono), monospace",
                  }}
                  labelStyle={{
                    color: "#0D213D",
                    fontWeight: 600,
                    marginBottom: "2px",
                  }}
                />
                <Bar dataKey="count" radius={[0, 3, 3, 0]}>
                  {statusChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
