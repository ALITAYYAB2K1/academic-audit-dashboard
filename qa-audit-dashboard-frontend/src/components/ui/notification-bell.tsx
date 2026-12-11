"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Flame, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiRequest } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import {
  NotificationItem,
  NotificationsResponse,
  NotificationType,
  UserRole,
} from "@/types/api";

export function NotificationBell() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isSuperAdmin = user?.role === UserRole.SUPER_ADMIN;

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiRequest<NotificationsResponse>("/api/notifications"),
    enabled: isAuthenticated,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiRequest("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => {
      toast.success("All notifications marked as read.");
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const escalationScanMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ dueSoonCount: number; escalatedCount: number }>(
        "/api/notifications/run-escalation-scan",
        { method: "POST" }
      ),
    onSuccess: (res) => {
      toast.success(
        `Escalation scan complete: ${res.dueSoonCount} due-soon alerts, ${res.escalatedCount} overdue Major NCs escalated.`
      );
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to run escalation scan."
      );
    },
  });

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  function handleNotificationClick(item: NotificationItem) {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    setOpen(false);
    if (item.entityType === "Observation" && item.entityId) {
      router.push(`/observations/${item.entityId}`);
    } else if (item.entityType === "AuditCycle") {
      router.push("/cycles");
    } else if (item.entityType === "Evidence") {
      router.push("/audit");
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        className="relative inline-flex items-center gap-1.5 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2.5 py-1.5 text-[12px] font-semibold text-[#182230] transition-colors hover:border-[#0D213D] hover:bg-[#EFE5C8]/60 cursor-pointer"
      >
        <Bell className="h-4 w-4 text-[#0D213D]" />
        <span className="hidden sm:inline">Alerts</span>
        {unreadCount > 0 && (
          <span className="inline-flex min-w-[18px] items-center justify-center rounded bg-[#A63232] px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#F4F0E6] tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[360px] max-w-[92vw] rounded-md border border-[#CFC6B4] bg-[#F4F0E6]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#E2DACB]/80 px-4 py-2.5">
            <div>
              <div className="font-serif text-[15px] font-semibold text-[#182230]">
                Directorate Alerts
              </div>
              <div className="font-mono text-[10px] text-[#4F5B6B] tabular-nums">
                {unreadCount} unread · {items.length} recent
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 rounded border border-[#CFC6B4] bg-[#F4F0E6] px-2 py-1 text-[11px] font-semibold text-[#0D213D] hover:border-[#0D213D] cursor-pointer"
              >
                <CheckCheck className="h-3 w-3" />
                Mark all read
              </button>
            )}
          </div>

          {/* SUPER_ADMIN Escalation Scan Trigger */}
          {isSuperAdmin && (
            <div className="flex items-center justify-between border-b border-[#CFC6B4] bg-[#EFE5C8]/60 px-4 py-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7A5907]">
                <Flame className="h-3.5 w-3.5 text-[#A63232]" />
                CAP Escalation Engine
              </span>
              <button
                type="button"
                disabled={escalationScanMutation.isPending}
                onClick={() => escalationScanMutation.mutate()}
                className="rounded bg-[#0D213D] px-2.5 py-1 text-[11px] font-semibold text-[#F4F0E6] hover:bg-[#163156] disabled:opacity-55 cursor-pointer"
              >
                {escalationScanMutation.isPending
                  ? "Scanning..."
                  : "Run Escalation Scan"}
              </button>
            </div>
          )}

          {/* List */}
          <div className="max-h-[340px] divide-y divide-[#CFC6B4] overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-[#4F5B6B]">
                No notifications recorded yet.
              </div>
            ) : (
              items.map((item) => {
                const isUrgent =
                  item.type === NotificationType.CAP_OVERDUE_ESCALATED ||
                  item.type === NotificationType.CAP_REOPENED;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={cn(
                      "flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#EFEAE0] cursor-pointer",
                      !item.isRead && "bg-[#EFE5C8]/35",
                      isUrgent && "border-l-[3px] border-l-[#A63232]"
                    )}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isUrgent ? (
                        <ShieldAlert className="h-4 w-4 text-[#A63232]" />
                      ) : (
                        <span
                          className={cn(
                            "mt-1 block h-2 w-2 rounded-full",
                            item.isRead ? "bg-[#CFC6B4]" : "bg-[#B8860B]"
                          )}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold leading-snug text-[#182230]">
                        {item.title}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[#4F5B6B]">
                        {item.message}
                      </p>
                      <div className="mt-1 font-mono text-[10px] text-[#4F5B6B] tabular-nums">
                        {formatDateTime(item.createdAt)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
