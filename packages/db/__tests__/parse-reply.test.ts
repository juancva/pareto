import { describe, expect, it } from "vitest";
import { z } from "zod/v4";

import { AppError, errorDetail } from "../src/errors";
import { parseReply } from "../src/parse-reply";

const member = z.object({ email: z.string(), role: z.enum(["owner", "member"]) });

function failureOf(data: unknown): unknown {
  try {
    parseReply(member, data, "get_member");
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("parseReply", () => {
  it("returns the reply when it has the shape we use", () => {
    const reply = { email: "ana@example.test", role: "owner" };
    expect(parseReply(member, reply, "get_member")).toEqual(reply);
  });

  it("does not tell the person that their own input was wrong", () => {
    const failure = failureOf({ email: "ana@example.test", role: "king" });
    expect(failure).toBeInstanceOf(AppError);
    expect(failure).toMatchObject({ code: "unexpected" });
  });

  it("names the source and the fields, never the values", () => {
    const { message } = errorDetail(failureOf({ email: 42, role: "secret-value" }));
    expect(message).toBe(
      "Unexpected reply from get_member: email invalid_type, role invalid_value",
    );
  });

  it("names a reply that is wrong as a whole", () => {
    const { message } = errorDetail(failureOf(null));
    expect(message).toBe("Unexpected reply from get_member: (root) invalid_type");
  });
});
