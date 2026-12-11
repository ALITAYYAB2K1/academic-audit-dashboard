"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { BuCrest } from "@/components/ui/bu-crest";
import { GlassCard } from "@/components/ui/glass-card";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      router.replace(isAuthenticated ? "/dashboard" : "/login");
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6">
      <GlassCard
        variant="elevated"
        className="flex flex-col items-center px-8 py-7 text-center animate-glass-enter"
      >
        <BuCrest size={48} />
        <h1 className="mt-4 font-serif text-[21px] font-semibold text-[var(--ink-primary)]">
          BU Quality Directorate
        </h1>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
          Initializing Academic Mock Audit Portal
        </p>
        <div className="mt-4 h-1.5 w-44 overflow-hidden rounded-full bg-[var(--glass-recessed)]">
          <div className="h-full w-2/3 rounded-full skeleton-parchment" />
        </div>
      </GlassCard>
    </main>
  );
}
