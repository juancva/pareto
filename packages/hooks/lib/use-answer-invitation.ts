"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { succeed } from "@repo/db/call-function";

import { workspaceKeys } from "./queries/workspaces";

interface Answer {
  code: string;
  accept: boolean;
}

export function useAnswerInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...workspaceKeys.all, "answer-invitation"],
    onMutate: ({ code }) =>
      queryClient.cancelQueries({ queryKey: workspaceKeys.myInvitation(code) }),
    mutationFn: ({ code, accept }: Answer): Promise<string | null> =>
      succeed(createClient().rpc("answer_my_invitation", { p_code: code, p_accept: accept })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
    onSettled: (_publicId, error, { code }) => {
      if (error) void queryClient.invalidateQueries({ queryKey: workspaceKeys.myInvitation(code) });
    },
  });
}
