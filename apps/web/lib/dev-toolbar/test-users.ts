import type { WorkspaceRole } from "@repo/types/auth";

export const TEST_WORKSPACES = {
  northwind: { publicId: "ws_NorthwindSeed111", name: "Northwind" },
  acme: { publicId: "ws_AcmeSeed11111111", name: "Acme" },
  juniper: { publicId: "ws_JuniperSeed11111", name: "Juniper Studio" },
} as const;

interface TestMembership {
  workspace: keyof typeof TEST_WORKSPACES;
  workspaceRole: WorkspaceRole;
}

export interface TestUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isAppAdmin?: true;
  memberships: readonly TestMembership[];
  invitation?: TestMembership;
  isDeactivated?: boolean;
  note?: string;
  isPreferred?: boolean;
}

export const PENDING_INVITATION_CODE = "invitation-of-sofia-turner";

export const TEST_USERS: readonly TestUser[] = [
  {
    id: "admin",
    firstName: "Rachel",
    lastName: "Peterson",
    email: "admin@example.test",
    isAppAdmin: true,
    memberships: [{ workspace: "northwind", workspaceRole: "owner" }],
    isPreferred: true,
  },
  {
    id: "owner",
    firstName: "Andrew",
    lastName: "Philips",
    email: "owner@example.test",
    memberships: [{ workspace: "acme", workspaceRole: "owner" }],
    note: "Acme",
    isPreferred: true,
  },
  {
    id: "member",
    firstName: "Maya",
    lastName: "Scott",
    email: "member@example.test",
    memberships: [
      { workspace: "northwind", workspaceRole: "member" },
      { workspace: "acme", workspaceRole: "admin" },
    ],
    note: "Northwind",
    isPreferred: true,
  },
  {
    id: "owner-empty",
    firstName: "Marcus",
    lastName: "Hill",
    email: "owner-empty@example.test",
    memberships: [{ workspace: "juniper", workspaceRole: "owner" }],
    note: "Empty workspace",
  },
  {
    id: "invited",
    firstName: "Sofia",
    lastName: "Turner",
    email: "invited@example.test",
    memberships: [],
    invitation: { workspace: "northwind", workspaceRole: "member" },
    note: "Invitation pending",
  },
  {
    id: "deactivated",
    firstName: "Ethan",
    lastName: "Brooks",
    email: "deactivated@example.test",
    memberships: [{ workspace: "northwind", workspaceRole: "member" }],
    isDeactivated: true,
    note: "Deactivated",
  },
];
