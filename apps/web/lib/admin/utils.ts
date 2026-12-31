import { APP_ROLES, type AppRole } from "@repo/types/auth";

export const APP_ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  standard: "Standard",
};

export const APP_ROLE_OPTIONS = APP_ROLES.map((value) => ({ value, label: APP_ROLE_LABEL[value] }));

export const statusLabel = (isActive: boolean) => (isActive ? "Active" : "Deactivated");
