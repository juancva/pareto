"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { AdminUser } from "@/lib/hooks/use-admin-users";

function getInitials(firstName: string | null, lastName: string | null): string {
  const f = firstName?.charAt(0) ?? "";
  const l = lastName?.charAt(0) ?? "";
  return (f + l).toUpperCase() || "?";
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

export const columns: ColumnDef<AdminUser>[] = [
  {
    id: "user",
    header: "User",
    cell: ({ row }) => {
      const user = row.original;
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ") || "Unnamed";
      return (
        <div className="flex items-center gap-3">
          <Avatar className="size-8">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={fullName} />}
            <AvatarFallback className="text-xs">
              {getInitials(user.firstName, user.lastName)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-medium">{fullName}</span>
            <span className="text-muted-foreground text-xs">{user.email}</span>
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
      return <Badge variant={role === "admin" ? "default" : "secondary"}>{role}</Badge>;
    },
  },
  {
    id: "status",
    header: "Status",
    accessorKey: "isActive",
    cell: ({ row }) => {
      const active = row.original.isActive;
      return (
        <Badge variant={active ? "default" : "destructive"}>
          {active ? "Active" : "Deactivated"}
        </Badge>
      );
    },
  },
  {
    id: "joined",
    header: "Joined",
    accessorKey: "createdAt",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm">{formatDate(row.original.createdAt)}</span>
    ),
  },
  {
    id: "actions",
    header: "",
    cell: () => null, // Rendered by parent component via meta
    enableHiding: false,
  },
];
