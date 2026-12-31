export interface TestUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "Admin" | "Owner" | "Member";
  note?: string;
  isPreferred?: boolean;
  hasPendingInvitation?: boolean;
  isDeactivated?: boolean;
  memberships: readonly {
    organization: keyof typeof TEST_ORGANIZATIONS;
    orgRole: "owner" | "admin" | "member";
  }[];
}

export const PENDING_INVITATION_CODE = "invitation-of-sofia-turner";

export const TEST_ORGANIZATIONS = {
  northwind: { publicId: "org_NorthwindSeed111", name: "Northwind" },
  acme: { publicId: "org_AcmeSeed11111111", name: "Acme" },
  juniper: { publicId: "org_JuniperSeed11111", name: "Juniper Studio" },
} as const;

export const TEST_USERS: readonly TestUser[] = [
  {
    id: "admin",
    firstName: "Rachel",
    lastName: "Peterson",
    email: "admin@example.test",
    role: "Admin",
    isPreferred: true,
    memberships: [{ organization: "northwind", orgRole: "owner" }],
  },
  {
    id: "owner",
    firstName: "Andrew",
    lastName: "Philips",
    email: "owner@example.test",
    role: "Owner",
    note: "Acme",
    isPreferred: true,
    memberships: [{ organization: "acme", orgRole: "owner" }],
  },
  {
    id: "member",
    firstName: "Maya",
    lastName: "Scott",
    email: "member@example.test",
    role: "Member",
    note: "Northwind",
    isPreferred: true,
    memberships: [
      { organization: "northwind", orgRole: "member" },
      { organization: "acme", orgRole: "admin" },
    ],
  },
  {
    id: "owner-empty",
    firstName: "Marcus",
    lastName: "Hill",
    email: "owner-empty@example.test",
    role: "Owner",
    note: "Empty organization",
    memberships: [{ organization: "juniper", orgRole: "owner" }],
  },
  {
    id: "invited",
    firstName: "Sofia",
    lastName: "Turner",
    email: "invited@example.test",
    role: "Member",
    note: "Invitation pending",
    hasPendingInvitation: true,
    memberships: [],
  },
  {
    id: "deactivated",
    firstName: "Ethan",
    lastName: "Brooks",
    email: "deactivated@example.test",
    role: "Member",
    note: "Deactivated",
    isDeactivated: true,
    memberships: [{ organization: "northwind", orgRole: "member" }],
  },
];
