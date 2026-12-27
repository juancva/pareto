export const organizationKeys = {
  all: ["organizations"] as const,
  mine: () => [...organizationKeys.all, "mine"] as const,
  one: (id: string) => [...organizationKeys.all, id] as const,
  members: (id: string, filters: object) =>
    [...organizationKeys.one(id), "members", filters] as const,
  invitations: (id: string) => [...organizationKeys.one(id), "invitations"] as const,
};
