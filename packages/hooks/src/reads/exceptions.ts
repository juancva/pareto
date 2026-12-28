interface Approval {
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
      function: "is_active_user",
      reason: "Tells policies and functions if the caller is deactivated.",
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
  inputs: [],
};
