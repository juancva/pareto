import { AppError } from "@repo/db/errors";

const LONGEST_WAIT_MS = 60_000;

interface Waiter {
  resolve: (token: string) => void;
  reject: (cause: Error) => void;
}

export interface HumanProof {
  solved: (token: string) => void;
  expired: () => void;
  failed: (reason: string) => void;
  renewed: () => void;
  abandoned: () => void;
  take: () => Promise<string>;
}

export function createHumanProof(): HumanProof {
  let token: string | null = null;
  let failure: Error | null = null;
  let waiter: Waiter | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const nextToken = async () => {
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
      failure = null;
      token = solvedToken;
      waiter?.resolve(solvedToken);
    },
    expired() {
      token = null;
    },
    failed(reason) {
      token = null;
      failure = new Error(`Turnstile failed: ${reason}`);
      waiter?.reject(failure);
    },
    renewed() {
      token = null;
      failure = null;
    },
    abandoned() {
      clearTimeout(timer);
      waiter = null;
    },
    async take() {
      try {
        if (failure) throw failure;
        return token ?? (await nextToken());
      } catch (cause) {
        throw new AppError("human_check_failed", { cause });
      } finally {
        token = null;
      }
    },
  };
}
