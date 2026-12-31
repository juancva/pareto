import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorText } from "@repo/db/errors";
import { leaveAsAnotherUser } from "@/lib/auth/leave-as-another-user";
import { performLogout } from "@/lib/auth/logout";
import { reportFailure } from "@/lib/errors/report-failure";
import { signInAsTestUser } from "./sign-in-as-test-user";
import { SIGNED_OUT, type TestUserChoice } from "./test-user-choice";

interface Destination {
  choice: TestUserChoice;
  address: string;
  framedPage: Window | null | undefined;
}

const goAs = ({ choice, address, framedPage }: Destination) =>
  leaveAsAnotherUser(
    choice === SIGNED_OUT ? performLogout : () => signInAsTestUser(choice),
    address,
    framedPage ? [window, framedPage] : [window],
  );

export function useChangeUser() {
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: goAs,
    onMutate: () => setProblem(null),
    onError: (error) => setProblem(errorText(reportFailure("dev-toolbar", error))),
  });
  return {
    openAs: mutate,
    isChanging: isPending || isSuccess,
    problem,
    forgetProblem: () => setProblem(null),
  };
}
