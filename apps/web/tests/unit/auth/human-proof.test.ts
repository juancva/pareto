import { expect, it, vi } from "vitest";
import { createHumanProof } from "@/lib/auth/human-proof";

it("gives each proof to one request only, and the next one waits for another", async () => {
  const proof = createHumanProof();
  proof.solved("first");
  expect(await proof.take()).toBe("first");

  const received = vi.fn();
  const next = proof.take().then(received);
  await Promise.resolve();
  proof.solved("second");
  await next;
  expect(received).toHaveBeenCalledExactlyOnceWith("second");
});
