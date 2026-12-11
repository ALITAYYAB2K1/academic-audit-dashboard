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
          "flex shrink-0 items-center justify-center rounded border border-[#B8860B]/60 bg-[#163156] text-[#EFE5C8]",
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
        "flex shrink-0 items-center justify-center overflow-hidden rounded border border-[#B8860B]/40 bg-[#F4F0E6]/95 p-0.5",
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
