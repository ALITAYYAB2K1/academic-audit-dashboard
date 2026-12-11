"use client";

import React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardCycleTrend } from "@/types/api";
import { GlassCard } from "@/components/ui/glass-card";

interface CycleTrendsCardProps {
  trends: DashboardCycleTrend[];
  isLoading?: boolean;
}

export function CycleTrendsCard({ trends, isLoading }: CycleTrendsCardProps) {
  if (isLoading) {
    return (
      <GlassCard padded>
        <div className="h-5 w-64 rounded-lg skeleton-parchment" />
        <div className="mt-4 h-48 rounded-xl border border-[var(--border-glass)] skeleton-parchment" />
      </GlassCard>
    );
  }

  if (trends.length === 0) {
    return null;
  }

  const chartData = trends.map((t) => ({
    term: t.academicTerm,
    weighted: t.overallWeightedPercent,
    title: t.title,
  }));

  return (
    <GlassCard className="overflow-hidden animate-glass-enter">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-5 py-4">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[var(--ink-primary)]">
            Cycle-over-Cycle Compliance Progression
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
            Weighted auditor readiness trajectory across academic terms vs. 80%
            HEC benchmark.
          </p>
        </div>
        <span className="rounded-full border border-[color-mix(in_srgb,var(--brand-gold)_38%,transparent)] bg-[var(--brand-gold-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--brand-gold)] tabular-nums">
          {trends.length} TERM{trends.length === 1 ? "" : "S"}
        </span>
      </div>

      <div className="px-4 py-5">
        <div className="h-[215px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 14, right: 24, left: 0, bottom: 4 }}
            >
              <defs>
                <linearGradient id="buTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--status-ok)"
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--status-ok)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="term"
                tick={{
                  fill: "var(--ink-primary)",
                  fontSize: 11.5,
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
                axisLine={{ stroke: "var(--chart-grid)" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{
                  fill: "var(--chart-axis)",
                  fontSize: 11,
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <ReferenceLine
                y={80}
                stroke="var(--brand-gold)"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: "HEC 80%",
                  position: "insideTopRight",
                  fill: "var(--brand-gold)",
                  fontSize: 10.5,
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              />
              <Tooltip
                formatter={(val) => [
                  `${Number(val).toFixed(1)}%`,
                  "Weighted Score",
                ]}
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
              <Area
                type="monotone"
                dataKey="weighted"
                stroke="var(--brand-sky)"
                strokeWidth={2.2}
                fill="url(#buTrendFill)"
                dot={{
                  r: 4.5,
                  fill: "var(--brand-sky)",
                  stroke: "var(--bg-canvas)",
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 6,
                  fill: "var(--brand-gold)",
                  stroke: "var(--bg-canvas)",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </GlassCard>
  );
}
