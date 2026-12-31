"use client";

import { TriangleAlert } from "lucide-react";
import { ERROR_TEXT } from "@repo/db/errors";
import { useAdminUsers, type AdminUser } from "@repo/hooks";
import { isSameEmail } from "@repo/validators";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { APP_ROLE_LABEL } from "@/lib/admin/utils";

const ANY_USER = {
  page: 1,
  pageSize: 100,
  role: null,
  status: null,
  sortBy: "email",
  sortDir: "asc",
};

interface AccountWarningProps {
  email: string;
  currentUserId: string;
  onEditUser: (user: AdminUser) => void;
  onShowUser: (user: AdminUser) => void;
}

export function AccountWarning({
  email,
  currentUserId,
  onEditUser,
  onShowUser,
}: AccountWarningProps) {
  const { data, isPending } = useAdminUsers({ ...ANY_USER, search: email });
  if (isPending) return null;

  const user = data?.users.find((found) => isSameEmail(found.email, email));
  const { text, action } = adviceAbout(user, currentUserId);
  return (
    <Alert>
      <TriangleAlert aria-hidden="true" />
      <AlertDescription>{text}</AlertDescription>
      {user && action && (
        <Button
          type="button"
          variant="outline"
          className="col-start-2 mt-2 justify-self-start"
          onClick={() => (action === "Edit user" ? onEditUser(user) : onShowUser(user))}
        >
          {action}
        </Button>
      )}
    </Alert>
  );
}

interface Advice {
  text: string;
  action?: "Edit user" | "Show in the table";
}

function adviceAbout(user: AdminUser | undefined, currentUserId: string): Advice {
  if (!user) return { text: ERROR_TEXT.has_account };
  if (user.id === currentUserId) return { text: "This is your own address." };
  if (!user.isActive) {
    return {
      text: "This person already has an account, but it is deactivated. Reactivate it instead.",
      action: "Show in the table",
    };
  }
  return {
    text: `This person already has an account as ${APP_ROLE_LABEL[user.appRole]}. Change their role instead.`,
    action: "Edit user",
  };
}
