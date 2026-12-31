"use client";

import { ERROR_TEXT } from "@repo/db/errors";
import { useAdminUsers, type AdminUser, type AdminUsersParams } from "@repo/hooks";
import { isSameEmail } from "@repo/validators";

import { WarningAlert } from "@/components/admin/warning-alert";
import { APP_ROLE_LABEL } from "@/lib/admin/utils";

const ENOUGH_TO_SEE_A_SECOND_USER = 2;

const usersWithAddress = (email: string): AdminUsersParams => ({
  page: 1,
  pageSize: ENOUGH_TO_SEE_A_SECOND_USER,
  search: email,
  role: null,
  status: null,
  sortBy: "email",
  sortDir: "asc",
});

interface AccountWarningProps {
  email: string;
  currentUserId: string;
  onEditUser: (user: AdminUser, foundWith: AdminUsersParams) => void;
  onShowUser: (user: AdminUser) => void;
}

export function AccountWarning({
  email,
  currentUserId,
  onEditUser,
  onShowUser,
}: AccountWarningProps) {
  const params = usersWithAddress(email);
  const { data, isPending } = useAdminUsers(params);
  if (isPending) return null;

  const [user, second] = data?.users.filter((found) => isSameEmail(found.email, email)) ?? [];
  const { text, action } = second ? SHARED_ADDRESS : adviceAbout(user, currentUserId);
  return (
    <WarningAlert
      action={
        user &&
        action && {
          label: action,
          onClick: () => (action === "Edit user" ? onEditUser(user, params) : onShowUser(user)),
        }
      }
    >
      {text}
    </WarningAlert>
  );
}

interface Advice {
  text: string;
  action?: "Edit user" | "Show in the table";
}

const SHARED_ADDRESS: Advice = {
  text: "More than one user has this address.",
  action: "Show in the table",
};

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
