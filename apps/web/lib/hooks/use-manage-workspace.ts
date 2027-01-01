"use client";

import { useMutation, useQueryClient, type MutationFunction } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { callFunction, succeed } from "@repo/db/call-function";
import { parseReply } from "@repo/db/parse-reply";
import {
  workspaceKeys,
  readLatestOnConflict,
  renamedWorkspaceSchema,
  saveVersioned,
  type MyWorkspace,
} from "@repo/hooks";
import type { WorkspaceRole } from "@repo/types/auth";
import type { InvitePersonValues } from "@repo/validators";

import { reportFailure } from "@/lib/errors/report-failure";

type OnDone<Input> = (input: Input) => void;

interface WorkspaceChange<Input> {
  mutationFn: MutationFunction<unknown, Input>;
  onDone?: OnDone<Input>;
}

function useWorkspaceChange<Input>(source: string, { mutationFn, onDone }: WorkspaceChange<Input>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (_reply, input) => onDone?.(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
    onError: (error) => reportFailure(`workspace.${source}`, error),
  });
}

interface Rename {
  name: string;
  expectedUpdatedAt: string;
}

export const useRenameWorkspace = (workspaceId: string) =>
  useWorkspaceChange("rename", {
    mutationFn: ({ name, expectedUpdatedAt }: Rename, { client }) =>
      saveVersioned(client, {
        queryKey: workspaceKeys.mine(),
        idField: "id",
        expectedUpdatedAt,
        save: async () => {
          const reply = await succeed(
            createClient().rpc("update_workspace_name", {
              p_workspace_id: workspaceId,
              p_name: name,
              p_expected_updated_at: expectedUpdatedAt,
            }),
          );
          return parseReply(renamedWorkspaceSchema, reply, "update_workspace_name");
        },
      }),
  });

interface RoleChange {
  userId: string;
  workspaceRole: WorkspaceRole;
  expectedRole: WorkspaceRole;
}

export const useChangeMemberRole = (workspaceId: string, onDone: OnDone<RoleChange>) =>
  useWorkspaceChange("change-role", {
    mutationFn: ({ userId, workspaceRole, expectedRole }, { client }) =>
      readLatestOnConflict(client, workspaceKeys.members(workspaceId, {}), () =>
        succeed(
          createClient().rpc("update_member_role", {
            p_workspace_id: workspaceId,
            p_user_id: userId,
            p_new_role: workspaceRole,
            p_expected_role: expectedRole,
          }),
        ),
      ),
    onDone,
  });

export const useRemoveMember = (workspaceId: string, onDone: OnDone<string>) =>
  useWorkspaceChange("remove-member", {
    mutationFn: (userId) =>
      succeed(
        createClient().rpc("remove_workspace_member", {
          p_workspace_id: workspaceId,
          p_user_id: userId,
        }),
      ),
    onDone,
  });

export const useSendInvitation = ({ publicId }: MyWorkspace, onDone: OnDone<InvitePersonValues>) =>
  useWorkspaceChange("invite", {
    mutationFn: ({ email, workspaceRole }) =>
      callFunction("send-workspace-invitation", {
        workspace_id: publicId,
        email,
        workspace_role: workspaceRole,
      }),
    onDone,
  });

export const useWithdrawInvitation = (workspaceId: string) =>
  useWorkspaceChange("withdraw-invitation", {
    mutationFn: (invitationId: string) =>
      succeed(
        createClient().rpc("revoke_workspace_invitation", {
          p_workspace_id: workspaceId,
          p_invitation_id: invitationId,
        }),
      ),
  });
