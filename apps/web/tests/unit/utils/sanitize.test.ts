/**
 * Unit tests for lib/utils/sanitize.ts.
 * P0: security-critical utilities used in SQL ILIKE calls and file storage.
 * Tests: happy path + all error branches + boundary cases.
 */

import { describe, it, expect } from "vitest";
import { sanitizeSearchQuery, sanitizeFilename } from "@/lib/utils/sanitize";

// ---------------------------------------------------------------------------
// sanitizeSearchQuery
// ---------------------------------------------------------------------------

describe("sanitizeSearchQuery", () => {
  it("returns normal text unchanged (modulo trim/collapse)", () => {
    expect(sanitizeSearchQuery("john doe")).toBe("john doe");
  });

  it("trims leading and trailing whitespace", () => {
    expect(sanitizeSearchQuery("  hello  ")).toBe("hello");
  });

  it("collapses multiple internal spaces into one", () => {
    expect(sanitizeSearchQuery("first   last")).toBe("first last");
  });

  it("escapes SQL LIKE wildcard %", () => {
    expect(sanitizeSearchQuery("100%")).toBe("100\\%");
  });

  it("escapes every % when multiple are present", () => {
    expect(sanitizeSearchQuery("50% off 100%")).toBe("50\\% off 100\\%");
  });

  it("escapes SQL LIKE single-char wildcard _", () => {
    expect(sanitizeSearchQuery("user_name")).toBe("user\\_name");
  });

  it("preserves the underscore (escaped, not stripped)", () => {
    // The underscore must still be present — only escaped for SQL safety.
    const result = sanitizeSearchQuery("hello_world");
    expect(result).toContain("_");
    expect(result).toBe("hello\\_world");
  });

  it("escapes backslash (LIKE escape character itself)", () => {
    expect(sanitizeSearchQuery("C:\\Users")).toBe("C:\\\\Users");
  });

  it("escapes all three special chars in one string", () => {
    expect(sanitizeSearchQuery("100%_test\\path")).toBe("100\\%\\_test\\\\path");
  });

  it("returns empty string for empty input", () => {
    expect(sanitizeSearchQuery("")).toBe("");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(sanitizeSearchQuery("   ")).toBe("");
  });

  it("handles a string with only special characters", () => {
    expect(sanitizeSearchQuery("%_%")).toBe("\\%\\_\\%");
  });
});

// ---------------------------------------------------------------------------
// sanitizeFilename
// ---------------------------------------------------------------------------

describe("sanitizeFilename", () => {
  it("returns a clean filename unchanged", () => {
    expect(sanitizeFilename("report.pdf")).toBe("report.pdf");
  });

  it("strips Unix path traversal (../)", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("etcpasswd");
  });

  it("strips Windows path traversal (..\\ with backslash)", () => {
    expect(sanitizeFilename("..\\..\\windows\\system32\\cmd.exe")).toBe("windowssystem32cmd.exe");
  });

  it("strips forward slashes (path separators)", () => {
    expect(sanitizeFilename("path/to/file.txt")).toBe("pathtofile.txt");
  });

  it("strips backslashes (Windows path separators)", () => {
    expect(sanitizeFilename("path\\to\\file.txt")).toBe("pathtofile.txt");
  });

  it("decodes URL-encoded forward slash (%2F) before stripping", () => {
    expect(sanitizeFilename("path%2Fto%2Ffile.txt")).toBe("pathtofile.txt");
  });

  it("decodes URL-encoded path traversal (%2E%2E) before stripping", () => {
    // %2E%2E decodes to .. which is then stripped
    expect(sanitizeFilename("%2E%2E%2Fetc%2Fpasswd")).toBe("etcpasswd");
  });

  it("handles malformed URL encoding without throwing", () => {
    // %ZZ is invalid percent-encoding; function must not throw
    expect(() => sanitizeFilename("%ZZfile.txt")).not.toThrow();
    // The raw string should still be partially cleaned
    const result = sanitizeFilename("%ZZfile.txt");
    expect(result).toBeTruthy();
  });

  it("strips ASCII control characters (0x00-0x1f)", () => {
    const withControl = "file\x00name\x1f.txt";
    expect(sanitizeFilename(withControl)).toBe("filename.txt");
  });

  it('strips OS-problematic characters (<>:"|?*)', () => {
    expect(sanitizeFilename('report<2024>:"final"|?.txt')).toBe("report2024final.txt");
  });

  it("handles OS-reserved name CON", () => {
    const result = sanitizeFilename("CON");
    expect(result).toBe("_CON");
  });

  it("handles OS-reserved name PRN", () => {
    expect(sanitizeFilename("PRN.txt")).toBe("_PRN.txt");
  });

  it("handles OS-reserved name NUL (case-insensitive)", () => {
    expect(sanitizeFilename("nul.log")).toBe("_nul.log");
  });

  it("handles OS-reserved name COM1", () => {
    expect(sanitizeFilename("COM1.txt")).toBe("_COM1.txt");
  });

  it("handles OS-reserved name LPT9", () => {
    expect(sanitizeFilename("LPT9.pdf")).toBe("_LPT9.pdf");
  });

  it("does NOT prefix non-reserved names that start with common letters", () => {
    // CONCERT starts with CON but is not reserved
    expect(sanitizeFilename("CONCERT.pdf")).toBe("CONCERT.pdf");
  });

  it("strips leading dots (hidden-file prevention on Unix)", () => {
    expect(sanitizeFilename(".hidden")).toBe("hidden");
  });

  it("strips trailing dots (Windows filesystem restriction)", () => {
    expect(sanitizeFilename("filename.")).toBe("filename");
  });

  it("strips leading and trailing spaces from the overall filename", () => {
    // Spaces at the edges of the full string are removed; the extension is
    // part of the string so the space immediately before ".txt" is preserved
    // as an internal space (not an edge space) after the extension is detached.
    // Practical takeaway: don't rely on this for filenames like "  name  .txt".
    expect(sanitizeFilename("  myfile.txt  ")).toBe("myfile.txt");
  });

  it("returns 'file' when input is empty string", () => {
    expect(sanitizeFilename("")).toBe("file");
  });

  it("returns 'file' when input reduces to nothing after stripping", () => {
    // Only control characters — all stripped, nothing remains
    expect(sanitizeFilename("\x00\x01\x02")).toBe("file");
  });

  it("returns 'file' when input is only dots", () => {
    expect(sanitizeFilename("...")).toBe("file");
  });

  it("truncates filename to 255 characters", () => {
    const longName = "a".repeat(300);
    const result = sanitizeFilename(longName);
    expect(result.length).toBe(255);
  });

  it("preserves extension when truncating to 255 characters", () => {
    const longBase = "a".repeat(300);
    const name = `${longBase}.pdf`;
    const result = sanitizeFilename(name);
    expect(result.length).toBe(255);
    expect(result.endsWith(".pdf")).toBe(true);
  });

  it("handles filename at exactly 255 characters without truncating", () => {
    const name = "a".repeat(251) + ".pdf"; // 255 chars total
    const result = sanitizeFilename(name);
    expect(result.length).toBe(255);
    expect(result).toBe(name);
  });

  it("preserves extension on a filename just below the limit", () => {
    const name = "a".repeat(250) + ".pdf"; // 254 chars — under limit
    const result = sanitizeFilename(name);
    expect(result).toBe(name);
  });
});
