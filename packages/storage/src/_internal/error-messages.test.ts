/**
 * Unit tests for toUploadUserMessage.
 * P2 — storage utility coverage.
 */

import { describe, it, expect } from "vitest";
import { toUploadUserMessage } from "./error-messages";

describe("toUploadUserMessage", () => {
  it("maps RLS error (code 42501) to permission message", () => {
    expect(toUploadUserMessage({ code: "42501", message: "permission denied" })).toContain(
      "permission",
    );
  });

  it("maps bucket-not-found error to availability message", () => {
    expect(toUploadUserMessage(new Error("Bucket not found"))).toContain("unavailable");
  });

  it("maps payload-too-large error to size message", () => {
    expect(toUploadUserMessage(new Error("Payload too large"))).toContain("too large");
  });

  it("maps TypeError (network) to network message", () => {
    expect(toUploadUserMessage(new TypeError("Failed to fetch"))).toContain("Network error");
  });

  it("maps timeout message to timeout copy", () => {
    expect(toUploadUserMessage(new Error("Upload timed out after 30000ms"))).toContain(
      "timed out",
    );
  });

  it("returns fallback for unknown errors", () => {
    expect(toUploadUserMessage(new Error("some random error"))).toBe(
      "Upload failed. Please try again.",
    );
  });

  it("returns fallback for null", () => {
    expect(toUploadUserMessage(null)).toBe("Upload failed. Please try again.");
  });

  it("returns fallback for a string that matches nothing", () => {
    expect(toUploadUserMessage("something weird")).toBe("Upload failed. Please try again.");
  });
});
