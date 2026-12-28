import { describe, it, expect } from "vitest";
import { getInitials } from "../src/index";

describe("getInitials", () => {
  it("should return first + last initials uppercased when both names are provided", () => {
    expect(getInitials("Juan", "Doe")).toBe("JD");
  });

  it("should return first 2 chars of first name when only first name has 2+ chars", () => {
    expect(getInitials("Carlos")).toBe("CA");
  });

  it("should return first char of first name when only first name has 1 char", () => {
    expect(getInitials("Z")).toBe("Z");
  });

  it("should return first 2 chars of last name when only last name has 2+ chars", () => {
    expect(getInitials(undefined, "Smith")).toBe("SM");
  });

  it("should return first char of last name when only last name has 1 char", () => {
    expect(getInitials(undefined, "X")).toBe("X");
  });

  it("should return first char of email when no names are provided", () => {
    expect(getInitials(undefined, undefined, "laura.perez@example.test")).toBe("L");
  });

  it("should return 'U' when all inputs are undefined", () => {
    expect(getInitials()).toBe("U");
  });

  it("should return 'U' when all inputs are empty strings", () => {
    expect(getInitials("", "", "")).toBe("U");
  });

  it("should treat whitespace-only first name as empty and fall through", () => {
    expect(getInitials("   ", "Rivera")).toBe("RI");
  });

  it("should treat whitespace-only last name as empty and fall through", () => {
    expect(getInitials("   ", "   ", "test@example.test")).toBe("T");
  });

  it("should treat whitespace-only inputs as empty and return 'U'", () => {
    expect(getInitials("   ", "   ", "   ")).toBe("U");
  });

  it("should prefer both-names branch over single-name branch", () => {
    expect(getInitials("A", "Diaz")).toBe("AD");
  });

  it("should return initials uppercased from lowercase inputs", () => {
    expect(getInitials("ana", "bolivar")).toBe("AB");
  });
});
