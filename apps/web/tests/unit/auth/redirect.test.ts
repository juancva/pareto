// @vitest-environment node

import { describe, expect, it } from "vitest";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

describe("validateRedirectUrl", () => {
  it.each([
    "/",
    "/portal",
    "/account/settings",
    "/portal?tab=billing",
    "/portal#section",
    "/update-password",
    "/error",
    "/logout-history",
    "/portal/logout",
    "/portal?from=/logout",
    "/portal/caf%C3%A9",
  ])("keeps %s, a page of the app", (url) => {
    expect(validateRedirectUrl(url)).toBe(url);
  });

  it.each([
    "http://evil.com/phish",
    "https://evil.com/steal-tokens",
    "//evil.com",
    "%2F%2Fevil.com",
    "/%2Fevil.com",
    "/portal\\..\\evil",
    "/.//evil.com",
    "/x/..//evil.com",
    "/%2e//evil.com",
  ])("refuses %s, which can leave the app", (url) => {
    expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it.each(["/path\nheader: injected", "/path%0aheader:injected", "/path%0dheader", "/path\u007f"])(
    "refuses %j, which can add a header",
    (url) => {
      expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    },
  );

  it.each([
    "/login",
    "/login?next=/portal",
    "/sign-up",
    "/forgot-password",
    "/confirm",
    "/callback",
    "/callback/nested",
    "/./login",
    "/x/../login?return-url=/account",
    "/%6cogin",
  ])("refuses %s, a page to sign in", (url) => {
    expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it.each([
    "/logout",
    "/logout/",
    "/logout/now",
    "/logout?x=1",
    "/logout#x",
    "/./logout",
    "/portal/../logout",
    "/portal/%2e%2e/logout",
    "/%6cogout",
    "/%6C%6F%67%6F%75%74",
    "/logout%2Fnow",
  ])("refuses %s, which would end the session that just started", (url) => {
    expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it.each([null, "", "/portal/%"])("goes to the default page for %j", (url) => {
    expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it.each([
    [null, "/login"],
    ["https://evil.com", "/login"],
    ["/account", "/account"],
  ])("with a fallback of its own sends %j to %s", (url, destination) => {
    expect(validateRedirectUrl(url, "/login")).toBe(destination);
  });
});
