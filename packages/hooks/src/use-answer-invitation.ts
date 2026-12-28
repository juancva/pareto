"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";

import { organizationKeys } from "./query-keys/organizations";

interface Answer {
  code: string;
  accept: boolean;
}

export function useAnswerInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    onMutate: ({ code }) =>
      queryClient.cancelQueries({ queryKey: organizationKeys.myInvitation(code) }),
    mutationFn: async ({ code, accept }: Answer): Promise<string | null> => {
      const { data, error } = await createClient().rpc("answer_my_invitation", {
        p_code: code,
        p_accept: accept,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: organizationKeys.all }),
    onError: (_error, { code }) => {
      void queryClient.invalidateQueries({ queryKey: organizationKeys.myInvitation(code) });
    },
  });
}
