import type { UserProfile } from "@repo/hooks";

export const hasFullName = ({ first_name, last_name }: UserProfile) =>
  first_name !== null && last_name !== null;
