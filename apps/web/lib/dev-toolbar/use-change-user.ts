import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorText } from "@repo/db/errors";
import { leaveAsAnotherUser } from "@/lib/auth/leave-as-another-user";
import { DEACTIVATED } from "@/lib/auth/login-reasons";
import { performLogout } from "@/lib/auth/logout";
import { reportFailure } from "@/lib/errors/report-failure";
import { signInAsTestUser } from "./sign-in-as-test-user";
import { SIGNED_OUT, type TestUserChoice } from "./test-user-choice";

interface Destination {
  choice: TestUserChoice;
  address: string;
}

async function goAs({ choice, address }: Destination): Promise<string | null> {
  if (choice === SIGNED_OUT) {
    await leaveAsAnotherUser(performLogout, address);
    return null;
  }
  const outcome = await signInAsTestUser(choice, address);
  return outcome === "deactivated" ? DEACTIVATED.description : null;
}

export function useChangeUser() {
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: goAs,
    onMutate: () => setProblem(null),
    onError: (error) => setProblem(errorText(reportFailure("dev-toolbar", error))),
    onSuccess: setProblem,
  });
  const pageIsLeaving = isSuccess && !problem;
  return { openAs: mutate, isChanging: isPending || pageIsLeaving, problem };
}
