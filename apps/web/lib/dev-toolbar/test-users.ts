import { invitationPath } from "@/lib/routes";

export interface TestUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "Admin" | "Owner" | "Member";
  note?: string;
  isPreferred?: boolean;
  landingPath?: string;
}

export const PENDING_INVITATION_CODE = "invitation-of-sofia-turner";

export const TEST_USERS: readonly TestUser[] = [
  {
    id: "admin",
    firstName: "Rachel",
    lastName: "Peterson",
    email: "admin@example.test",
    role: "Admin",
    isPreferred: true,
  },
  {
    id: "owner",
    firstName: "Andrew",
    lastName: "Philips",
    email: "owner@example.test",
    role: "Owner",
    note: "Acme",
    isPreferred: true,
  },
  {
    id: "member",
    firstName: "Maya",
    lastName: "Scott",
    email: "member@example.test",
    role: "Member",
    note: "Northwind",
    isPreferred: true,
  },
  {
    id: "owner-empty",
    firstName: "Marcus",
    lastName: "Hill",
    email: "owner-empty@example.test",
    role: "Owner",
    note: "Empty organization",
  },
  {
    id: "invited",
    firstName: "Sofia",
    lastName: "Turner",
    email: "invited@example.test",
    role: "Member",
    note: "Invitation pending",
    landingPath: invitationPath(PENDING_INVITATION_CODE),
  },
  {
    id: "deactivated",
    firstName: "Ethan",
    lastName: "Brooks",
    email: "deactivated@example.test",
    role: "Member",
    note: "Deactivated",
  },
];
