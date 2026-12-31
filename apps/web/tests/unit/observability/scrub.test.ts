// @vitest-environment node

import { describe, it, expect } from "vitest";
import { scrubError } from "@/lib/observability/scrub";
import { POSTHOG_POLICY, scrub } from "@/lib/sanitization/scrub";

const scrubPII = <T>(value: T) => scrub(value, POSTHOG_POLICY);

describe("what PostHog may not see", () => {
  it("redacts the IP address of a visitor", () => {
    expect(scrubPII({ ip: "203.0.113.5", zip_file: "a.zip" })).toEqual({
      ip: "[redacted]",
      zip_file: "a.zip",
    });
  });
});

describe("addresses in free text", () => {
  it.each(["203.0.113.5", "2001:db8::1", "2001:db8:0:0:0:0:0:1", "::1"])(
    "redacts %s in a message, a cause and a stack",
    (address) => {
      const error = new Error(`refused ${address}`, { cause: new Error(`from [${address}]:443`) });
      error.stack = `Error: refused ${address}\n    at connect (net.js:12:34)`;
      const safe = scrubError(error) as Error;
      expect(safe.message).toBe("refused [redacted]");
      expect(safe.stack).toBe("Error: refused [redacted]\n    at connect (net.js:12:34)");
      expect((safe.cause as Error).message).toBe("from [[redacted]]:443");
    },
  );

  it.each([
    "Chrome/120.0.0.0 Safari/537.36",
    "next 16.5.3",
    "at 10:00:00",
    "'x'::date and std::vector",
    "css ::after",
  ])("leaves %j alone", (text) => {
    expect(scrubPII(text)).toBe(text);
  });
});

describe("scrubError", () => {
  it("strips URL queries from message, stack and cause, and keeps the line numbers", () => {
    const error = new Error("Failed to parse URL from /api/x?token_hash=abc", {
      cause: new Error("GET https://app.test/y#access_token=abc"),
    });
    error.stack = `${error.message}\n    at load (https://app.test/chunk.js?dpl=abc:12:34)\n    at https://app.test/z.js?dpl=abc:5:6`;

    const safe = scrubError(error) as Error;

    expect(safe.message).toBe("Failed to parse URL from /api/x?[redacted]");
    expect(safe.stack).toBe(
      "Failed to parse URL from /api/x?[redacted]\n    at load (https://app.test/chunk.js?[redacted]:12:34)\n    at https://app.test/z.js?[redacted]:5:6",
    );
    expect((safe.cause as Error).message).toBe("GET https://app.test/y#[redacted]");
    expect((safe.cause as Error).stack).not.toContain("access_token");
  });
});
