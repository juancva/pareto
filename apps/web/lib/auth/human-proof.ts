import { AppError } from "@repo/db/errors";

const LONGEST_WAIT_MS = 60_000;

interface Waiter {
  resolve: (token: string) => void;
  reject: (cause: Error) => void;
}

export interface HumanProof {
  solved: (token: string) => void;
  expired: () => void;
  failed: () => void;
  take: () => Promise<string>;
}

export function createHumanProof(): HumanProof {
  let token: string | null = null;
  let hasFailed = false;
  let waiter: Waiter | null = null;

  const nextToken = async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<string>((resolve, reject) => {
        waiter = { resolve, reject };
        timer = setTimeout(
          () => reject(new Error("Turnstile gave no answer in time")),
          LONGEST_WAIT_MS,
        );
      });
    } finally {
      clearTimeout(timer);
      waiter = null;
    }
  };

  return {
    solved(solvedToken) {
      hasFailed = false;
      token = solvedToken;
      waiter?.resolve(solvedToken);
    },
    expired() {
      token = null;
    },
    failed() {
      token = null;
      hasFailed = true;
      waiter?.reject(new Error("Turnstile reported a failure"));
    },
    async take() {
      try {
        if (hasFailed) throw new Error("Turnstile had already failed");
        return token ?? (await nextToken());
      } catch (cause) {
        throw new AppError("human_check_failed", { cause });
      } finally {
        token = null;
      }
    },
  };
}
