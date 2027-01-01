import { ORG_ROLE_LABEL } from "@/lib/organizations/org-roles";
import type { TestUser } from "./test-users";

export const roleOf = ({ isAppAdmin, memberships, invitation }: TestUser) =>
  isAppAdmin ? "Admin" : ORG_ROLE_LABEL[(memberships[0] ?? invitation)?.orgRole ?? "member"];
