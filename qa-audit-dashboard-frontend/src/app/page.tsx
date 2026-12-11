"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { BuCrest } from "@/components/ui/bu-crest";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      router.replace(isAuthenticated ? "/dashboard" : "/login");
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#E8E2D5] px-6 text-[#182230]">
      <div className="flex flex-col items-center rounded-md border border-[#CFC6B4] bg-[#F4F0E6] px-8 py-7 text-center">
        <BuCrest size={48} />
        <h1 className="mt-4 font-serif text-[20px] font-semibold text-[#0D213D]">
          BU Quality Directorate
        </h1>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#4F5B6B]">
          Initializing Academic Mock Audit Portal
        </p>
        <div className="mt-4 h-1.5 w-40 overflow-hidden rounded bg-[#E2DACB]">
          <div className="h-full w-2/3 rounded bg-[#0D213D] parchment-skeleton" />
        </div>
      </div>
    </main>
  );
}
