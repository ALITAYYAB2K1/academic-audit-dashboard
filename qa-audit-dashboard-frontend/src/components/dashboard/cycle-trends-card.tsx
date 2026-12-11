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

interface CycleTrendsCardProps {
  trends: DashboardCycleTrend[];
  isLoading?: boolean;
}

export function CycleTrendsCard({ trends, isLoading }: CycleTrendsCardProps) {
  if (isLoading) {
    return (
      <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6] p-5">
        <div className="h-5 w-64 rounded parchment-skeleton" />
        <div className="mt-4 h-48 rounded border border-[#CFC6B4] parchment-skeleton" />
      </section>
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
    <section className="rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B4] bg-[#E2DACB]/55 px-5 py-3.5">
        <div>
          <h2 className="font-serif text-[18px] font-semibold leading-snug text-[#182230]">
            Cycle-over-Cycle Compliance Progression
          </h2>
          <p className="mt-0.5 text-[12px] text-[#4F5B6B]">
            Weighted auditor readiness trajectory across academic terms vs. 80% HEC benchmark.
          </p>
        </div>
        <span className="rounded border border-[#B8860B]/40 bg-[#EFE5C8] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#7A5907] tabular-nums">
          {trends.length} TERM{trends.length === 1 ? "" : "S"}
        </span>
      </div>

      <div className="px-4 py-4">
        <div className="h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 14, right: 24, left: 0, bottom: 4 }}
            >
              <CartesianGrid
                stroke="#CFC6B4"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="term"
                tick={{
                  fill: "#182230",
                  fontSize: 11.5,
                  fontFamily: "var(--font-ibm-plex-mono), monospace",
                }}
                axisLine={{ stroke: "#CFC6B4" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{
                  fill: "#4F5B6B",
                  fontSize: 11,
                  fontFamily: "var(--font-ibm-plex-mono), monospace",
                }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <ReferenceLine
                y={80}
                stroke="#B8860B"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: "HEC 80%",
                  position: "insideTopRight",
                  fill: "#7A5907",
                  fontSize: 10,
                  fontFamily: "var(--font-ibm-plex-mono), monospace",
                }}
              />
              <Tooltip
                formatter={(val) => [`${Number(val).toFixed(1)}%`, "Weighted Score"]}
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
              <Area
                type="monotone"
                dataKey="weighted"
                stroke="#0D213D"
                strokeWidth={2}
                fill="#3E6250"
                fillOpacity={0.18}
                dot={{ r: 4, fill: "#0D213D", stroke: "#F4F0E6", strokeWidth: 1.5 }}
                activeDot={{ r: 5, fill: "#B8860B", stroke: "#0D213D", strokeWidth: 1.5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
