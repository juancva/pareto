import type { OrgRole } from "@repo/types/auth";

export const TEST_ORGANIZATIONS = {
  northwind: { publicId: "org_NorthwindSeed111", name: "Northwind" },
  acme: { publicId: "org_AcmeSeed11111111", name: "Acme" },
  juniper: { publicId: "org_JuniperSeed11111", name: "Juniper Studio" },
} as const;

interface TestMembership {
  organization: keyof typeof TEST_ORGANIZATIONS;
  orgRole: OrgRole;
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
    memberships: [{ organization: "northwind", orgRole: "owner" }],
    isPreferred: true,
  },
  {
    id: "owner",
    firstName: "Andrew",
    lastName: "Philips",
    email: "owner@example.test",
    memberships: [{ organization: "acme", orgRole: "owner" }],
    note: "Acme",
    isPreferred: true,
  },
  {
    id: "member",
    firstName: "Maya",
    lastName: "Scott",
    email: "member@example.test",
    memberships: [
      { organization: "northwind", orgRole: "member" },
      { organization: "acme", orgRole: "admin" },
    ],
    note: "Northwind",
    isPreferred: true,
  },
  {
    id: "owner-empty",
    firstName: "Marcus",
    lastName: "Hill",
    email: "owner-empty@example.test",
    memberships: [{ organization: "juniper", orgRole: "owner" }],
    note: "Empty organization",
  },
  {
    id: "invited",
    firstName: "Sofia",
    lastName: "Turner",
    email: "invited@example.test",
    memberships: [],
    invitation: { organization: "northwind", orgRole: "member" },
    note: "Invitation pending",
  },
  {
    id: "deactivated",
    firstName: "Ethan",
    lastName: "Brooks",
    email: "deactivated@example.test",
    memberships: [{ organization: "northwind", orgRole: "member" }],
    isDeactivated: true,
    note: "Deactivated",
  },
];
