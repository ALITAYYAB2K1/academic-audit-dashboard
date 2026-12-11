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
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { apiRequest } from "@/lib/api";
import { cn, getRoleLabel } from "@/lib/utils";
import { DashboardSummary, UserRole } from "@/types/api";
import { BuCrest } from "@/components/ui/bu-crest";
import { NotificationBell } from "@/components/ui/notification-bell";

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
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  // Lightweight cached summary query so sidebar badge stays live across pages
  const { data: navSummary } = useQuery({
    queryKey: ["dashboard-summary", "nav-badge"],
    queryFn: () => apiRequest<DashboardSummary>("/api/dashboard/summary"),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-screen bg-[#E8E2D5]">
        <aside className="hidden w-[224px] shrink-0 border-r border-[#163156] bg-[#0D213D] p-5 lg:block">
          <div className="h-9 w-36 rounded bg-[#163156]" />
          <div className="mt-8 space-y-2.5">
            <div className="h-9 rounded bg-[#163156]/80" />
            <div className="h-9 rounded bg-[#163156]/60" />
            <div className="h-9 rounded bg-[#163156]/60" />
            <div className="h-9 rounded bg-[#163156]/60" />
          </div>
        </aside>
        <main className="flex-1 p-6">
          <div className="h-12 w-72 rounded parchment-skeleton" />
          <div className="mt-6 h-32 w-full rounded-md border border-[#CFC6B4] parchment-skeleton" />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-80 rounded-md border border-[#CFC6B4] parchment-skeleton lg:col-span-2" />
            <div className="h-80 rounded-md border border-[#CFC6B4] parchment-skeleton" />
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
    <div className="flex h-full flex-col justify-between bg-[#0D213D] text-[#F4F0E6]">
      <div>
        {/* Institutional Header */}
        <div className="border-b border-[#F4F0E6]/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <BuCrest size={36} />
            <div className="min-w-0">
              <div className="font-serif text-[16px] font-semibold leading-tight tracking-[-0.01em] text-[#F4F0E6]">
                Bahria University
              </div>
              <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#D4A017]">
                Quality Directorate
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded border border-[#B8860B]/35 bg-[#163156]/80 px-2.5 py-1">
            <span className="font-mono text-[10.5px] font-medium tracking-[0.04em] text-[#EFE5C8] tabular-nums">
              01 · Mock Audit
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#D4A017]" />
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="px-2.5 py-4" aria-label="Primary Navigation">
          <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#F4F0E6]/45">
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
                      "group relative flex items-center justify-between rounded px-2.5 py-2 text-[13px] font-medium transition-colors duration-150",
                      active
                        ? "bg-[#163156] text-[#F4F0E6]"
                        : "text-[#F4F0E6]/75 hover:bg-[#163156]/60 hover:text-[#F4F0E6]"
                    )}
                  >
                    {active && (
                      <span
                        className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-[#B8860B]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          active
                            ? "text-[#D4A017]"
                            : "text-[#F4F0E6]/55 group-hover:text-[#EFE5C8]"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    {item.badgeCount !== undefined && item.badgeCount > 0 && (
                      <span
                        className={cn(
                          "ml-2 inline-flex min-w-[20px] items-center justify-center rounded px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums",
                          item.badgeIsAlert
                            ? "bg-[#A63232] text-[#F4F0E6]"
                            : "bg-[#B8860B]/25 text-[#EFE5C8]"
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
      <div className="border-t border-[#F4F0E6]/10 p-3">
        <div className="rounded border border-[#F4F0E6]/12 bg-[#163156]/70 p-3">
          <div className="truncate text-[13px] font-semibold text-[#F4F0E6]">
            {user.fullName}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-[#B8860B]/40 bg-[#B8860B]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-[#EFE5C8]">
              {getRoleLabel(user.role)}
            </span>
            {user.department?.code && (
              <span className="rounded border border-[#3E6250]/60 bg-[#3E6250]/35 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#DCE8E0]">
                {user.department.code}
              </span>
            )}
          </div>
          <div className="mt-1.5 truncate rounded border border-[#F4F0E6]/12 bg-[#0D213D]/80 px-1.5 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.04em] text-[#DCE8E0]">
            {campusBadgeLabel}
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded border border-[#F4F0E6]/15 bg-[#0D213D] px-2.5 py-1.5 text-[12px] font-medium text-[#F4F0E6]/85 transition-colors duration-150 hover:border-[#F4F0E6]/35 hover:bg-[#163156] hover:text-[#F4F0E6] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#E8E2D5] text-[#182230]">
      {/* Desktop Fixed Rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[224px] shrink-0 border-r border-[#163156] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Top Drawer Header */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-[#163156] bg-[#0D213D] px-4 text-[#F4F0E6] lg:hidden">
        <div className="flex items-center gap-2.5">
          <BuCrest size={28} />
          <div>
            <div className="font-serif text-[14px] font-semibold leading-none">
              Bahria University
            </div>
            <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#D4A017]">
              Quality Directorate · 01
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="rounded border border-[#F4F0E6]/20 p-1.5 text-[#F4F0E6] hover:bg-[#163156]"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0D213D]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-[248px] max-w-[82vw] flex-col">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-20 rounded border border-[#F4F0E6]/20 bg-[#163156] p-1 text-[#F4F0E6]"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Canvas */}
      <div className="flex min-w-0 flex-1 flex-col pt-14 lg:pl-[224px] lg:pt-0">
        {/* Global Slim Institutional Utility Strip with Live Notification Bell */}
        <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/65 px-5 py-2 lg:px-6">
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#4F5B6B]">
            <span>BU Quality Directorate</span>
            <span className="text-[#B5AA95]">·</span>
            <span className="font-semibold text-[#0D213D]">
              {campusBadgeLabel}
            </span>
          </div>
          <NotificationBell />
        </div>
        {children}
      </div>
    </div>
  );
}
