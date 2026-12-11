"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Flame, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/auth-context";
import { ApiError, apiRequest } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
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
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("keydown", handleEscape);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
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
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        aria-expanded={open}
        className="rounded-full px-3"
      >
        <Bell className="h-3.5 w-3.5 text-[var(--brand-navy)] dark:text-[var(--brand-sky)]" />
        <span className="hidden sm:inline">Alerts</span>
        {unreadCount > 0 && (
          <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--status-danger)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#FAF6EE] tabular-nums">
            {unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="glass-elevated animate-modal-enter absolute right-0 top-full z-50 mt-2 w-[372px] max-w-[92vw] overflow-hidden rounded-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] bg-[var(--glass-recessed)] px-4 py-3">
            <div>
              <div className="font-serif text-[15px] font-semibold text-[var(--ink-primary)]">
                Directorate Alerts
              </div>
              <div className="font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                {unreadCount} unread · {items.length} recent
              </div>
            </div>
            {unreadCount > 0 && (
              <Button
                variant="secondary"
                size="xs"
                loading={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
              >
                <CheckCheck className="h-3 w-3" />
                Mark all read
              </Button>
            )}
          </div>

          {/* SUPER_ADMIN Escalation Scan Trigger */}
          {isSuperAdmin && (
            <div className="flex items-center justify-between border-b border-[var(--border-glass)] bg-[var(--brand-gold-soft)] px-4 py-2.5">
              <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--ink-primary)]">
                <Flame className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                CAP Escalation Engine
              </span>
              <Button
                variant="primary"
                size="xs"
                loading={escalationScanMutation.isPending}
                onClick={() => escalationScanMutation.mutate()}
              >
                Run Escalation Scan
              </Button>
            </div>
          )}

          {/* List */}
          <div className="max-h-[340px] divide-y divide-[var(--border-glass)] overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-[var(--ink-secondary)]">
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
                      "flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[var(--glass-hover)] cursor-pointer",
                      !item.isRead && "bg-[var(--brand-gold-soft)]/50",
                      isUrgent && "border-l-[3px] border-l-[var(--status-danger)]"
                    )}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isUrgent ? (
                        <ShieldAlert className="h-4 w-4 text-[var(--status-danger)]" />
                      ) : (
                        <span
                          className={cn(
                            "mt-1 block h-2 w-2 rounded-full",
                            item.isRead
                              ? "bg-[var(--border-glass-strong)]"
                              : "bg-[var(--brand-gold)]"
                          )}
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold leading-snug text-[var(--ink-primary)]">
                        {item.title}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                        {item.message}
                      </p>
                      <div className="mt-1 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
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
