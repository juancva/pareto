import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { errorText } from "@repo/db/errors";
import { REASON_MESSAGES } from "@/lib/auth/login-reasons";
import { performLogout } from "@/lib/auth/logout";
import { reportFailure } from "@/lib/errors/report-failure";
import { signInAsTestUser } from "./sign-in-as-test-user";
import type { TestUser } from "./test-users";

export const SIGNED_OUT = "Signed out";
export type TestUserChoice = TestUser | typeof SIGNED_OUT;

async function changeTo(choice: TestUserChoice): Promise<string | null> {
  if (choice === SIGNED_OUT) {
    await performLogout();
    return null;
  }
  const outcome = await signInAsTestUser(choice);
  return REASON_MESSAGES.get(outcome)?.description ?? null;
}

function showTheCaseOf(choice: TestUserChoice): void {
  if (choice !== SIGNED_OUT && choice.landingPath) window.location.assign(choice.landingPath);
  else window.location.reload();
}

export function useChangeUser() {
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: changeTo,
    onMutate: () => setProblem(null),
    onError: (error) => setProblem(errorText(reportFailure("dev-toolbar", error))),
    onSuccess: (refusal, choice) => (refusal ? setProblem(refusal) : showTheCaseOf(choice)),
  });
  const pageIsReloading = isSuccess && !problem;
  return { changeUser: mutate, isChanging: isPending || pageIsReloading, problem };
}
