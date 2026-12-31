import { expect, it } from "vitest";
import { z } from "zod/v4";

import { errorDetail } from "../src/errors";
import { parseReply } from "../src/parse-reply";

const member = z.object({ email: z.string(), role: z.enum(["owner", "member"]) });

it("blames the reply and not the person, and names the source and the fields, never the values", () => {
  let failure: unknown;
  try {
    parseReply(member, { email: 42, role: "secret-value" }, "get_member");
  } catch (error) {
    failure = error;
  }
  expect(failure).toMatchObject({ code: "unexpected" });
  expect(errorDetail(failure).message).toBe(
    "Unexpected reply from get_member: email invalid_type, role invalid_value",
  );
});
