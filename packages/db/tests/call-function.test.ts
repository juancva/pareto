import { expect, it, vi } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../client", () => ({ createClient: () => ({ functions: { invoke } }) }));

import { callFunction, succeed } from "../call-function";
import { ERROR_TEXT } from "../errors";

it("answers what a write returned, and throws the refusal that supabase-js only returns", async () => {
  expect(await succeed(Promise.resolve({ data: "saved", error: null }))).toBe("saved");
  const refused = Promise.resolve({ data: null, error: { code: "INV07", message: "refused" } });
  await expect(succeed(refused)).rejects.toMatchObject({ code: "already_invited" });
});

function answersWith(body: unknown, status: number, headers: Record<string, string> = {}) {
  const response = Response.json(body, { status, headers });
  invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(response) });
}

const refusal = { data: null, error: { code: "INV09", message: "refused" } };

it("says when to try again, with the time that the function answered", async () => {
  answersWith(refusal, 429, { "Retry-After": "42" });
  await expect(callFunction("send", {})).rejects.toMatchObject({
    code: "too_many_app_invitations_to_address",
    message: "Too many invitations were sent to this address. Try again in 42 seconds.",
  });
});

it("invents no time when the function answered none", async () => {
  answersWith(refusal, 429);
  await expect(callFunction("send", {})).rejects.toThrow(/Try again later\.$/);
});

it("keeps the text of a refusal that has no time", async () => {
  answersWith({ data: null, error: { code: "INV07", message: "refused" } }, 409);
  await expect(callFunction("send", {})).rejects.toThrow(ERROR_TEXT.already_invited);
});
