"use client";

import React, { useState } from "react";
import { Shield } from "lucide-react";
import { cn } from "@/lib/utils";

interface BuCrestProps {
  size?: number;
  className?: string;
}

export function BuCrest({ size = 36, className }: BuCrestProps) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-xl border border-[#E2AE36]/55 bg-[#163156] text-[#F7DF9C] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]",
          className
        )}
        aria-label="Bahria University Crest"
      >
        <Shield className="h-1/2 w-1/2 stroke-[1.75]" />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2AE36]/45 bg-[#FAF6EE]/95 p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_6px_rgba(9,24,49,0.25)]",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/bu-logo.png"
        alt="Bahria University Emblem"
        width={size}
        height={size}
        onError={() => setImgError(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}
