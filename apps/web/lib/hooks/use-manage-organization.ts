"use client";

import { useMutation, useQueryClient, type MutationFunction } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { callFunction } from "@repo/db/call-function";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import {
  organizationKeys,
  readLatestOnConflict,
  renamedOrganizationSchema,
  saveVersioned,
  type MyOrganization,
} from "@repo/hooks";
import type { OrgRole } from "@repo/types/auth";
import type { InvitePersonValues } from "@repo/validators";

import { reportFailure } from "@/lib/errors/report-failure";

async function succeed<Reply>(
  request: PromiseLike<{ data: Reply; error: unknown }>,
): Promise<Reply> {
  const { data, error } = await request;
  if (error) throw toAppError(error);
  return data;
}

type OnDone<Input> = (input: Input) => void;

interface OrganizationChange<Input> {
  mutationFn: MutationFunction<unknown, Input>;
  onDone?: OnDone<Input>;
}

function useOrganizationChange<Input>(
  source: string,
  { mutationFn, onDone }: OrganizationChange<Input>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_reply, input) => onDone?.(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: organizationKeys.all }),
    onError: (error) => reportFailure(`organization.${source}`, error),
  });
}

interface Rename {
  name: string;
  expectedUpdatedAt: string;
}

export const useRenameOrganization = (organizationId: string) =>
  useOrganizationChange("rename", {
    mutationFn: ({ name, expectedUpdatedAt }: Rename, { client }) =>
      saveVersioned(client, {
        queryKey: organizationKeys.mine(),
        idField: "id",
        expectedUpdatedAt,
        save: async () => {
          const reply = await succeed(
            createClient().rpc("update_organization_name", {
              p_org_id: organizationId,
              p_name: name,
              p_expected_updated_at: expectedUpdatedAt,
            }),
          );
          return parseReply(renamedOrganizationSchema, reply, "update_organization_name");
        },
      }),
  });

interface RoleChange {
  userId: string;
  orgRole: OrgRole;
  expectedRole: OrgRole;
}

export const useChangeMemberRole = (organizationId: string, onDone: OnDone<RoleChange>) =>
  useOrganizationChange("change-role", {
    mutationFn: ({ userId, orgRole, expectedRole }, { client }) =>
      readLatestOnConflict(client, organizationKeys.members(organizationId, {}), () =>
        succeed(
          createClient().rpc("update_member_role", {
            p_org_id: organizationId,
            p_user_id: userId,
            p_new_role: orgRole,
            p_expected_role: expectedRole,
          }),
        ),
      ),
    onDone,
  });

export const useRemoveMember = (organizationId: string, onDone: OnDone<string>) =>
  useOrganizationChange("remove-member", {
    mutationFn: (userId) =>
      succeed(
        createClient().rpc("remove_organization_member", {
          p_org_id: organizationId,
          p_user_id: userId,
        }),
      ),
    onDone,
  });

export const useSendInvitation = (
  { publicId }: MyOrganization,
  onDone: OnDone<InvitePersonValues>,
) =>
  useOrganizationChange("invite", {
    mutationFn: ({ email, orgRole }) =>
      callFunction("send-organization-invitation", {
        organization_id: publicId,
        email,
        org_role: orgRole,
      }),
    onDone,
  });

export const useWithdrawInvitation = (organizationId: string, onDone: OnDone<string>) =>
  useOrganizationChange("withdraw-invitation", {
    mutationFn: (invitationId) =>
      succeed(
        createClient().rpc("revoke_organization_invitation", {
          p_org_id: organizationId,
          p_invitation_id: invitationId,
        }),
      ),
    onDone,
  });
