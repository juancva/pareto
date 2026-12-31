export interface TestUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "Admin" | "Owner" | "Member";
  note?: string;
}

export const TEST_USERS: readonly TestUser[] = [
  {
    id: "admin",
    firstName: "Rachel",
    lastName: "Peterson",
    email: "admin@example.test",
    role: "Admin",
  },
  {
    id: "owner",
    firstName: "Andrew",
    lastName: "Philips",
    email: "owner@example.test",
    role: "Owner",
    note: "Acme",
  },
  {
    id: "member",
    firstName: "Maya",
    lastName: "Scott",
    email: "member@example.test",
    role: "Member",
    note: "Northwind",
  },
];
