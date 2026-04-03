"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { AdminUser } from "@/lib/hooks/use-admin-users";
import { getInitials } from "@/lib/utils/initials";

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDate(iso: string): string {
  return DATE_FORMATTER.format(new Date(iso));
}

export const columns: ColumnDef<AdminUser>[] = [
  {
    id: "user",
    header: "User",
    cell: ({ row }) => {
      const user = row.original;
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ") || "Unnamed";
      return (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-8 shrink-0">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={fullName} />}
            <AvatarFallback className="text-xs">
              {getInitials(user.firstName, user.lastName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{fullName}</span>
            <span className="text-muted-foreground truncate text-xs">{user.email}</span>
          </div>
        </div>
      );
    },
  },
  {
    id: "role",
    header: "Role",
    accessorKey: "appRole",
    cell: ({ row }) => {
      const role = row.original.appRole;
      return (
        <Badge
          variant={role === "admin" ? "default" : "secondary"}
          className="pointer-events-none max-w-full cursor-default truncate capitalize"
        >
          {role}
        </Badge>
      );
    },
  },
  {
    id: "status",
    header: "Status",
    accessorKey: "isActive",
    meta: { hideBelowSm: true },
    cell: ({ row }) => {
      const active = row.original.isActive;
      return (
        <Badge
          variant={active ? "default" : "destructive"}
          className="pointer-events-none cursor-default"
        >
          {active ? "Active" : "Deactivated"}
        </Badge>
      );
    },
  },
  {
    id: "joined",
    header: "Joined",
    accessorKey: "createdAt",
    meta: { hideBelowLg: true },
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">{formatDate(row.original.createdAt)}</span>
    ),
  },
  {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: () => null, // Rendered by parent component via meta
    enableHiding: false,
  },
];
