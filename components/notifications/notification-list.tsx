"use client";

import { Info, CheckCircle2, AlertTriangle, XCircle, Settings, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useNotifications, useMarkRead, useMarkAllRead } from "@/lib/hooks/use-notifications";
import type { Notification, NotificationType } from "@/lib/hooks/use-notifications";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TYPE_ICONS: Record<NotificationType, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  system: Settings,
};

const TYPE_COLORS: Record<NotificationType, string> = {
  info: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  error: "text-destructive",
  system: "text-muted-foreground",
};

function formatRelativeTime(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) return "Unknown";
  const diffSeconds = Math.floor((now - then) / 1000);

  if (diffSeconds < 60) return "just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function NotificationItem({
  notification,
  onMarkRead,
}: {
  notification: Notification;
  onMarkRead: (id: number) => void;
}) {
  const Icon = TYPE_ICONS[notification.type];
  const colorClass = TYPE_COLORS[notification.type];

  return (
    <button
      type="button"
      aria-label={`${notification.title}${!notification.isRead ? ", unread" : ""}`}
      className={cn(
        "border-border hover:bg-accent flex w-full gap-3 border-b px-4 py-3 text-left transition-colors",
        !notification.isRead && "bg-accent/50",
      )}
      onClick={() => {
        if (!notification.isRead) {
          onMarkRead(notification.id);
        }
      }}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", colorClass)} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-sm",
            notification.isRead ? "text-muted-foreground" : "text-foreground font-medium",
          )}
        >
          {notification.title}
        </p>
        {notification.body && (
          <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs">{notification.body}</p>
        )}
        <p className="text-muted-foreground mt-1 text-xs">
          {formatRelativeTime(notification.createdAt)}
        </p>
      </div>
      {!notification.isRead && (
        <span aria-hidden="true" className="bg-primary mt-1.5 h-2 w-2 shrink-0 rounded-full" />
      )}
    </button>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={`skeleton-${i}`} className="border-border flex gap-3 border-b px-4 py-3">
          <Skeleton className="h-4 w-4 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function NotificationList() {
  const { data, isLoading, isError, refetch } = useNotifications();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  return (
    <div>
      {/* Header */}
      <div className="border-border flex items-center justify-between border-b px-4 py-3">
        <h3 className="text-foreground text-sm font-semibold">Notifications</h3>
        {data && data.notifications.some((n) => !n.isRead) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-auto px-2 py-1 text-xs"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
          >
            Mark all read
          </Button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <LoadingSkeleton />
      ) : isError ? (
        <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
          <p className="text-muted-foreground text-sm">Could not load notifications.</p>
          <Button variant="ghost" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : !data || data.notifications.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-4 py-8 text-center">
          <Bell className="text-muted-foreground mb-1 h-8 w-8 opacity-50" />
          <p className="text-muted-foreground text-sm">No notifications yet.</p>
        </div>
      ) : (
        <ScrollArea className="max-h-80">
          {data.notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkRead={(id) => markRead.mutate(id)}
            />
          ))}
        </ScrollArea>
      )}
    </div>
  );
}

export { NotificationList };
