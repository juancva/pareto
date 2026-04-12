/**
 * @priority P0
 * @domain auth
 * @covers OAuth PKCE flow: browser open, code extraction, session exchange, cancel, browser throw, missing code
 */
import { createClient } from "@blueprint/db";
import * as WebBrowser from "expo-web-browser";

import { signInWithOAuth } from "@/lib/auth/oauth";

const supabase = (createClient as jest.Mock)();
const mockSignInWithOAuth = supabase.auth.signInWithOAuth as jest.Mock;
const mockExchangeCode = supabase.auth.exchangeCodeForSession as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockSignInWithOAuth.mockResolvedValue({
    data: { url: "https://provider.test/auth" },
    error: null,
  });
  mockExchangeCode.mockResolvedValue({ error: null });
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
    type: "success",
    url: "blueprint://auth/callback?code=test-auth-code",
  });
});

describe("signInWithOAuth", () => {
  it("returns ok:true on successful OAuth flow", async () => {
    const result = await signInWithOAuth("github");

    expect(result).toEqual({ ok: true });
    expect(mockSignInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "github",
        options: expect.objectContaining({ skipBrowserRedirect: true }),
      })
    );
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalled();
    expect(mockExchangeCode).toHaveBeenCalledWith("test-auth-code");
  });

  it("returns cancelled when user dismisses browser", async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValueOnce({
      type: "cancel",
    });

    const result = await signInWithOAuth("apple");

    expect(result).toEqual({ ok: false, error: "Sign-in cancelled.", cancelled: true });
    expect(mockExchangeCode).not.toHaveBeenCalled();
  });

  it("returns error when signInWithOAuth fails", async () => {
    mockSignInWithOAuth.mockResolvedValueOnce({
      data: { url: null },
      error: { message: "Provider error" },
    });

    const result = await signInWithOAuth("github");

    expect(result).toEqual(expect.objectContaining({ ok: false }));
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  });

  it("returns error when code exchange fails", async () => {
    mockExchangeCode.mockResolvedValueOnce({
      error: { message: "Invalid code" },
    });

    const result = await signInWithOAuth("github");

    expect(result).toEqual(
      expect.objectContaining({ ok: false, error: expect.any(String) })
    );
  });

  it("handles browser throw (iOS interruption, system dialog)", async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockRejectedValueOnce(
      new Error("Interrupted by system dialog")
    );

    const result = await signInWithOAuth("github");

    expect(result).toEqual(expect.objectContaining({ ok: false }));
    expect(mockExchangeCode).not.toHaveBeenCalled();
  });

  it("handles callback URL without code param (access_denied)", async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValueOnce({
      type: "success",
      url: "blueprint://auth/callback?error=access_denied",
    });

    const result = await signInWithOAuth("github");

    expect(result).toEqual(expect.objectContaining({ ok: false }));
    expect(mockExchangeCode).not.toHaveBeenCalled();
  });
});
