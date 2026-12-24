"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { callFunction } from "@repo/db/call-function";
import { toAppError } from "@repo/db/errors";
import { organizationKeys } from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";
import type { InvitePersonValues } from "@repo/validators";

import { reportFailure } from "@/lib/errors/report-failure";

async function succeed(request: PromiseLike<{ error: unknown }>): Promise<void> {
  const { error } = await request;
  if (error) throw toAppError(error);
}

function useOrganizationChange<Input>(source: string, change: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey: organizationKeys.all }),
    onError: (error) => reportFailure(`organization.${source}`, error),
  });
}

export const useRenameOrganization = (organizationId: string) =>
  useOrganizationChange("rename", (name: string) =>
    succeed(
      createClient().rpc("update_organization_name", { p_org_id: organizationId, p_name: name }),
    ),
  );

export const useChangeMemberRole = (organizationId: string) =>
  useOrganizationChange(
    "change-role",
    ({ userId, orgRole }: { userId: string; orgRole: OrgRole }) =>
      succeed(
        createClient().rpc("update_member_role", {
          p_org_id: organizationId,
          p_user_id: userId,
          p_new_role: orgRole,
        }),
      ),
  );

export const useRemoveMember = (organizationId: string) =>
  useOrganizationChange("remove-member", (userId: string) =>
    succeed(
      createClient().rpc("remove_organization_member", {
        p_org_id: organizationId,
        p_user_id: userId,
      }),
    ),
  );

export const useSendInvitation = (organizationId: string) =>
  useOrganizationChange("invite", ({ email, orgRole }: InvitePersonValues) =>
    callFunction("send-organization-invitation", {
      organization_id: organizationId,
      email,
      org_role: orgRole,
    }),
  );

export const useWithdrawInvitation = (organizationId: string) =>
  useOrganizationChange("withdraw-invitation", (invitationId: string) =>
    succeed(
      createClient().rpc("revoke_organization_invitation", {
        p_org_id: organizationId,
        p_invitation_id: invitationId,
      }),
    ),
  );
