"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiRequest } from "@/lib/api";
import { cn, getRoleLabel } from "@/lib/utils";
import { DashboardSummary, UserRole } from "@/types/api";
import { BuCrest } from "@/components/ui/bu-crest";
import { NotificationBell } from "@/components/ui/notification-bell";
import { Button } from "@/components/ui/button";

interface AppShellProps {
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  badgeIsAlert?: boolean;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  const { data: navSummary } = useQuery({
    queryKey: ["dashboard-summary", "nav-badge"],
    queryFn: () => apiRequest<DashboardSummary>("/api/dashboard/summary"),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-screen">
        <aside
          className="hidden w-[236px] shrink-0 p-5 lg:block"
          style={{
            background: "var(--sidebar-bg)",
            borderRight: "1px solid var(--sidebar-border)",
          }}
        >
          <div className="h-9 w-36 rounded-lg bg-white/10" />
          <div className="mt-8 space-y-2.5">
            <div className="h-9 rounded-lg bg-white/10" />
            <div className="h-9 rounded-lg bg-white/8" />
            <div className="h-9 rounded-lg bg-white/8" />
            <div className="h-9 rounded-lg bg-white/8" />
          </div>
        </aside>
        <main className="flex-1 p-6">
          <div className="h-12 w-72 rounded-xl skeleton-parchment" />
          <div className="mt-6 h-32 w-full rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-80 rounded-2xl border border-[var(--border-glass)] skeleton-parchment lg:col-span-2" />
            <div className="h-80 rounded-2xl border border-[var(--border-glass)] skeleton-parchment" />
          </div>
        </main>
      </div>
    );
  }

  const overdueCount = navSummary?.kpis.overdueCapsCount ?? 0;
  const openObsCount = navSummary?.kpis.openObservations ?? 0;

  const isOrgAdmin =
    user.role === UserRole.SUPER_ADMIN || user.role === UserRole.CAMPUS_ADMIN;

  const navItems: NavItem[] = [
    {
      href: "/dashboard",
      label: "Audit Overview",
      icon: LayoutDashboard,
    },
    ...(isOrgAdmin
      ? [
          {
            href: "/organization",
            label: "Organization",
            icon: Building2,
          },
        ]
      : []),
    {
      href: "/cycles",
      label: "Cycles & Templates",
      icon: CalendarRange,
    },
    {
      href: "/audit",
      label: "Checklist & Evidence",
      icon: ClipboardCheck,
    },
    {
      href: "/observations",
      label: "Observations & CAPs",
      icon: AlertTriangle,
      badgeCount: overdueCount > 0 ? overdueCount : openObsCount,
      badgeIsAlert: overdueCount > 0,
    },
  ];

  const campusBadgeLabel =
    user.role === UserRole.SUPER_ADMIN
      ? "ALL 14 CAMPUSES · HEAD OFFICE"
      : user.campus?.name
      ? user.campus.name.toUpperCase()
      : "BU CAMPUS";

  const isNavActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const sidebarContent = (
    <div
      className="flex h-full flex-col justify-between text-[#F4EFE4]"
      style={{ background: "var(--sidebar-bg)" }}
    >
      <div>
        {/* Institutional Header */}
        <div className="border-b border-white/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <BuCrest size={38} />
            <div className="min-w-0">
              <div className="font-serif text-[16px] font-semibold leading-tight tracking-[-0.01em] text-[#F4EFE4]">
                Bahria University
              </div>
              <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E2AE36]">
                Quality Directorate
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-[#E2AE36]/30 bg-white/[0.06] px-3 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <span className="font-mono text-[10.5px] font-medium tracking-[0.04em] text-[#F4EFE4]/90 tabular-nums">
              01 · Mock Audit
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#E2AE36]" />
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-4" aria-label="Primary Navigation">
          <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[0.11em] text-[#F4EFE4]/45">
            Audit Workspace
          </div>
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "group relative flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-150",
                      active
                        ? "bg-white/[0.12] text-[#FAF6EE] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] border border-white/12"
                        : "text-[#F4EFE4]/75 hover:bg-white/[0.06] hover:text-[#FAF6EE] border border-transparent"
                    )}
                  >
                    {active && (
                      <span
                        className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#E2AE36]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          active
                            ? "text-[#E2AE36]"
                            : "text-[#F4EFE4]/55 group-hover:text-[#F4EFE4]"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    {item.badgeCount !== undefined && item.badgeCount > 0 && (
                      <span
                        className={cn(
                          "ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                          item.badgeIsAlert
                            ? "bg-[#C73636] text-[#FAF6EE]"
                            : "bg-[#E2AE36]/22 text-[#F5D78A]"
                        )}
                        title={
                          item.badgeIsAlert
                            ? `${item.badgeCount} overdue CAPs`
                            : `${item.badgeCount} open observations`
                        }
                      >
                        {item.badgeCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Bottom User Governance Card */}
      <div className="border-t border-white/10 p-3">
        <div className="rounded-xl border border-white/12 bg-white/[0.06] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="truncate text-[13px] font-semibold text-[#FAF6EE]">
            {user.fullName}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-[#E2AE36]/40 bg-[#E2AE36]/18 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-[#F7DF9C]">
              {getRoleLabel(user.role)}
            </span>
            {user.department?.code && (
              <span className="rounded-full border border-[#46B58B]/40 bg-[#46B58B]/18 px-2 py-0.5 font-mono text-[10px] font-medium text-[#AEE8CE]">
                {user.department.code}
              </span>
            )}
          </div>
          <div className="mt-2 truncate rounded-lg border border-white/10 bg-black/20 px-2 py-1 font-mono text-[9.5px] font-medium tracking-[0.04em] text-[#D7E2F1]">
            {campusBadgeLabel}
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-2.5 py-1.5 text-[12px] font-medium text-[#F4EFE4]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition-all duration-150 hover:bg-white/[0.14] hover:text-white active:scale-[0.985] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen text-[var(--ink-primary)]">
      {/* Desktop Fixed Rail */}
      <aside
        className="fixed inset-y-0 left-0 z-30 hidden w-[236px] shrink-0 lg:block"
        style={{ borderRight: "1px solid var(--sidebar-border)" }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Top Drawer Header */}
      <div
        className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between px-4 text-[#F4EFE4] lg:hidden"
        style={{
          background: "var(--sidebar-bg)",
          borderBottom: "1px solid var(--sidebar-border)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <BuCrest size={28} />
          <div>
            <div className="font-serif text-[14px] font-semibold leading-none">
              Bahria University
            </div>
            <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#E2AE36]">
              Quality Directorate · 01
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className="rounded-lg border border-white/20 p-1.5 text-[#F4EFE4] hover:bg-white/10 cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#E2AE36]" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-white/20 p-1.5 text-[#F4EFE4] hover:bg-white/10 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden animate-backdrop-enter">
          <div
            className="fixed inset-0 bg-[#081224]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-[256px] max-w-[84vw] flex-col">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-20 rounded-lg border border-white/20 bg-white/10 p-1 text-[#F4EFE4] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Canvas */}
      <div className="flex min-w-0 flex-1 flex-col pt-14 lg:pl-[236px] lg:pt-0">
        {/* Global Frosted Utility Strip */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-glass)] bg-[var(--glass-surface)] px-5 py-2.5 backdrop-blur-xl lg:px-6">
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
            <span className="hidden sm:inline">BU Quality Directorate</span>
            <span className="hidden sm:inline text-[var(--border-glass-strong)]">
              ·
            </span>
            <span className="font-semibold text-[var(--ink-primary)] truncate max-w-[220px] sm:max-w-none">
              {campusBadgeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Switch to Warm Parchment Light Mode"
                  : "Switch to Admiralty Dark Mode"
              }
              className="rounded-full px-3"
              title={
                theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[var(--brand-gold)]" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--brand-navy)]" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </Button>
            <NotificationBell />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
