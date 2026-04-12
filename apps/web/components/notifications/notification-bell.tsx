"use client";

import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnreadCount } from "@blueprint/hooks";
import { NotificationList } from "@/components/notifications/notification-list";

export function NotificationBell() {
  const { data: unreadCount, isLoading, isError } = useUnreadCount();

  const hasUnread = typeof unreadCount === "number" && unreadCount > 0;

  const ariaLabel = hasUnread ? `${unreadCount} unread notifications` : "Notifications";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative min-h-11 min-w-11"
          aria-label={ariaLabel}
        >
          {isLoading ? (
            <Skeleton className="h-5 w-5 rounded-full" />
          ) : (
            <>
              <Bell className="h-5 w-5" />
              {hasUnread && !isError && (
                <Badge
                  variant="destructive"
                  className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs"
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </Badge>
              )}
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 p-0"
        align="end"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const target = e.currentTarget as HTMLElement | null;
          const first = target?.querySelector<HTMLElement>(
            'button, [href], [tabindex]:not([tabindex="-1"])',
          );
          first?.focus();
        }}
      >
        <NotificationList />
      </PopoverContent>
    </Popover>
  );
}
