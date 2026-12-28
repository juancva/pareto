import { describe, it, expect } from "vitest";

import { extractStatusCode } from "./extract-status-code";

describe("extractStatusCode", () => {
  it("reads numeric status (RN adapter errors)", () => {
    expect(extractStatusCode(Object.assign(new Error("x"), { status: 413 }))).toBe(413);
  });

  it("reads numeric-string statusCode (supabase-js storage errors)", () => {
    expect(extractStatusCode({ statusCode: "503" })).toBe(503);
  });

  it("prefers the code of the answer over the HTTP status, which storage reports as 400", () => {
    expect(extractStatusCode({ status: 400, statusCode: "503" })).toBe(503);
  });

  it("returns null for network/timeout errors without status", () => {
    expect(extractStatusCode(new Error("Upload timed out after 30000ms"))).toBeNull();
    expect(extractStatusCode(null)).toBeNull();
    expect(extractStatusCode(undefined)).toBeNull();
    expect(extractStatusCode({ statusCode: "not-a-number" })).toBeNull();
  });
});
