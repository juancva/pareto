import type { Database } from "@repo/types/database";
import type { Approval } from "./exceptions";

interface AuthorizationCaller extends Approval {
  file: string;
  functions: readonly (keyof Database["public"]["Functions"])[];
}

const APPROVED = { approvedBy: "Juan", approvedOn: "2026-12-27" } as const;

export const AUTHORIZATION_CALLERS: readonly AuthorizationCaller[] = [
  {
    file: "packages/hooks/lib/subscribe-to-broadcast.ts",
    functions: ["get_my_actor_id"],
    reason: "The shared connection names the personal topic of the caller.",
    ...APPROVED,
  },
  {
    file: "apps/web/lib/auth/load-my-profile.ts",
    functions: ["get_my_profile"],
    reason: "Guards and logout decide with the role and the state of the caller.",
    ...APPROVED,
  },
  {
    file: "apps/web/lib/auth/record-oauth-consent.ts",
    functions: ["check_user_consent", "get_my_actor_id"],
    reason: "Decides which consents an OAuth sign-in still has to record, and for whom.",
    ...APPROVED,
  },
  {
    file: "apps/web/lib/admin/server-actions.ts",
    functions: ["get_supabase_login_subject"],
    reason: "Decides if the admin may change this user, and finds the login to change.",
    ...APPROVED,
  },
  {
    file: "apps/web/app/(app)/portal/page.tsx",
    functions: ["open_my_organization"],
    reason: "Creates the Organization of a first visit and picks the one to open.",
    ...APPROVED,
  },
  {
    file: "apps/web/components/activity-heartbeat.tsx",
    functions: ["touch_user_activity"],
    reason: "Records that the person is active while the tab is open.",
    ...APPROVED,
  },
  {
    file: "apps/web/lib/auth/record-consent.ts",
    functions: ["record_consent"],
    reason: "Records the consent to a published document.",
    ...APPROVED,
  },
  {
    file: "apps/web/lib/logging/index.ts",
    functions: ["log_event", "log_audit_event"],
    reason: "The server logger. It passes the function name in a variable.",
    ...APPROVED,
  },
];
