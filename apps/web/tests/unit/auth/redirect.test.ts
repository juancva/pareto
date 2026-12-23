import { describe, it, expect } from "vitest";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

describe("DEFAULT_AUTHENTICATED_ROUTE", () => {
  it("is a valid internal path", () => {
    expect(DEFAULT_AUTHENTICATED_ROUTE).toBe("/portal/dashboard");
  });
});

describe("validateRedirectUrl", () => {
  describe("valid internal paths", () => {
    it("returns the path unchanged for a simple route", () => {
      expect(validateRedirectUrl("/portal/dashboard")).toBe("/portal/dashboard");
    });

    it("returns the path unchanged for a nested route", () => {
      expect(validateRedirectUrl("/account/settings")).toBe("/account/settings");
    });

    it("preserves query params on a valid internal path", () => {
      expect(validateRedirectUrl("/portal/dashboard?tab=billing")).toBe(
        "/portal/dashboard?tab=billing",
      );
    });

    it("preserves fragment on a valid internal path", () => {
      expect(validateRedirectUrl("/portal/dashboard#section")).toBe("/portal/dashboard#section");
    });

    it("accepts the root path /", () => {
      expect(validateRedirectUrl("/")).toBe("/");
    });
  });

  describe("open redirect prevention", () => {
    it("returns default when url is an absolute http URL", () => {
      expect(validateRedirectUrl("http://evil.com/phish")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default when url is an absolute https URL", () => {
      expect(validateRedirectUrl("https://evil.com/steal-tokens")).toBe(
        DEFAULT_AUTHENTICATED_ROUTE,
      );
    });

    it("returns default for protocol-relative URL (// prefix)", () => {
      expect(validateRedirectUrl("//evil.com")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default for %2F%2F encoding trick (maps to // after decode)", () => {
      expect(validateRedirectUrl("%2F%2Fevil.com")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default when url contains a backslash (path traversal)", () => {
      expect(validateRedirectUrl("/portal\\..\\evil")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default when url contains a newline character (header injection)", () => {
      expect(validateRedirectUrl("/path\nevil-header: injected")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default when url contains %0a (URL-encoded newline)", () => {
      expect(validateRedirectUrl("/path%0aevil-header:injected")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default when url contains %0d (URL-encoded carriage return)", () => {
      expect(validateRedirectUrl("/path%0devil")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it.each(["/.//evil.com", "/x/..//evil.com", "/%2e//evil.com"])(
      "returns default when %s becomes another host after the browser resolves its dots",
      (url) => {
        expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
      },
    );

    it.each(["/./login", "/x/../login?return-url=/account"])(
      "returns default when %s resolves to a sign-in page",
      (url) => {
        expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
      },
    );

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
    ])("returns default for %s, which would end the session that just started", (url) => {
      expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it.each(["/%6cogin", "/%2Fevil.com", "/portal/%"])("returns default for %s", (url) => {
      expect(validateRedirectUrl(url)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it.each(["/logout-history", "/portal/logout", "/portal?from=/logout", "/portal/caf%C3%A9"])(
      "keeps %s, which is another page",
      (url) => {
        expect(validateRedirectUrl(url)).toBe(url);
      },
    );
  });

  describe("null / empty / falsy inputs", () => {
    it("returns default for null", () => {
      expect(validateRedirectUrl(null)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("returns default for empty string", () => {
      expect(validateRedirectUrl("")).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });
  });

  describe("custom fallback", () => {
    it("returns the custom fallback when url is null and fallback is provided", () => {
      expect(validateRedirectUrl(null, "/login")).toBe("/login");
    });

    it("returns the custom fallback when url is an external URL", () => {
      expect(validateRedirectUrl("https://evil.com", "/")).toBe("/");
    });

    it("returns the valid url (ignores fallback) when url is a safe internal path", () => {
      expect(validateRedirectUrl("/account", "/login")).toBe("/account");
    });
  });
});
