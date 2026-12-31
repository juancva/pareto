export interface Approval {
  reason: string;
  approvedBy: string;
  approvedOn: `${number}-${number}-${number}`;
}

interface GateException extends Approval {
  function: string;
}

interface InputException extends Approval {
  read: string;
  table: `${string}.${string}`;
  refetchMs: number;
}

export interface ReadExceptions {
  gates: readonly GateException[];
  inputs: readonly InputException[];
}

export const DEFAULT_REFETCH_MS = 5 * 60 * 1000;

const EVERY_MINUTE = 60 * 1000;

const APPROVED = { approvedBy: "Juan", approvedOn: "2026-12-27" } as const;

export const READ_EXCEPTIONS: ReadExceptions = {
  gates: [
    {
      function: "check_user_consent",
      reason: "Tells the server if a person still has to accept the published terms.",
      ...APPROVED,
    },
    {
      function: "get_my_actor_id",
      reason: "Tells policies and functions who the caller is.",
      ...APPROVED,
    },
    {
      function: "is_admin",
      reason: "Tells policies and functions if the caller is an App Admin.",
      ...APPROVED,
    },
    {
      function: "is_org_admin",
      reason: "Tells functions if the caller manages an Organization.",
      ...APPROVED,
    },
    {
      function: "my_memberships",
      reason: "Tells policies and functions which Organizations the caller belongs to.",
      ...APPROVED,
    },
  ],
  inputs: [
    {
      read: "get_admin_users",
      table: "public.user_activity",
      refetchMs: EVERY_MINUTE,
      reason: "The heartbeat of every open tab writes it, so a notice for each would be constant.",
      ...APPROVED,
    },
    {
      read: "get_admin_users",
      table: "auth.users",
      refetchMs: EVERY_MINUTE,
      reason: "Shows the last sign-in. Supabase Auth writes this table and it sends no notice.",
      ...APPROVED,
    },
    {
      read: "get_admin_users",
      table: "private.logins",
      refetchMs: EVERY_MINUTE,
      reason: "Finds the login of each Profile, to show the last sign-in. It sends no notice.",
      ...APPROVED,
    },
    {
      read: "get_app_invitations",
      table: "auth.users",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Tells if the inviter can still sign in, so if the invitation can be used.",
      approvedBy: "Juan",
      approvedOn: "2026-12-31",
    },
    {
      read: "get_app_invitations",
      table: "private.logins",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Finds the login of the inviter. It sends no notice.",
      approvedBy: "Juan",
      approvedOn: "2026-12-31",
    },
    {
      read: "get_my_invitation",
      table: "auth.users",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Checks the confirmed address of the caller and that the inviter can sign in.",
      ...APPROVED,
    },
    {
      read: "get_my_invitation",
      table: "private.logins",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Finds the login of the caller and of the inviter. It sends no notice.",
      ...APPROVED,
    },
    {
      read: "get_organization_invitations",
      table: "auth.users",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Tells if the inviter can still sign in, so if the invitation can be used.",
      ...APPROVED,
    },
    {
      read: "get_organization_invitations",
      table: "private.logins",
      refetchMs: DEFAULT_REFETCH_MS,
      reason: "Finds the login of the inviter. It sends no notice.",
      ...APPROVED,
    },
  ],
};
