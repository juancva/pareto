/**
 * Unit tests for getUploadErrorMessage.
 * P1 — guards the user-facing error allowlist (no raw-error leak to UI).
 */

import { describe, it, expect } from "vitest";
import {
  getUploadErrorMessage,
  UPLOAD_USER_FACING_MESSAGES,
  VALIDATION_ERROR_PREFIXES,
} from "./errors";

describe("getUploadErrorMessage", () => {
  it("returns an allowlisted message verbatim", () => {
    const msg = UPLOAD_USER_FACING_MESSAGES[0];
    expect(getUploadErrorMessage(new Error(msg))).toBe(msg);
  });

  it("returns a message matching a validation prefix (static)", () => {
    const msg = "This file type is not supported.";
    expect(getUploadErrorMessage(new Error(msg))).toBe(msg);
  });

  it("returns a message matching a validation prefix (dynamic suffix)", () => {
    // VALIDATION_ERROR_PREFIXES includes "File must be smaller than" as a prefix.
    expect(VALIDATION_ERROR_PREFIXES.some((p) => "File must be smaller than 5 MB.".startsWith(p))).toBe(
      true,
    );
    expect(getUploadErrorMessage(new Error("File must be smaller than 5 MB."))).toBe(
      "File must be smaller than 5 MB.",
    );
  });

  it("returns the fallback for a short raw error that is NOT on the allowlist (regression guard)", () => {
    // A raw Postgrest/RLS error is short (<=200 chars) but must NEVER leak to the UI.
    const raw = new Error("new row violates row-level security policy for table objects");
    expect(getUploadErrorMessage(raw)).toBe("Upload failed. Please try again.");
  });

  it("returns the custom fallback when provided", () => {
    expect(getUploadErrorMessage(new Error("unmapped"), "Could not upload avatar.")).toBe(
      "Could not upload avatar.",
    );
  });

  it("returns the fallback for non-Error values", () => {
    expect(getUploadErrorMessage(null)).toBe("Upload failed. Please try again.");
    expect(getUploadErrorMessage("plain string")).toBe("Upload failed. Please try again.");
    expect(getUploadErrorMessage(undefined)).toBe("Upload failed. Please try again.");
  });

  it("returns the fallback for an Error with an empty message", () => {
    expect(getUploadErrorMessage(new Error(""))).toBe("Upload failed. Please try again.");
  });
});
