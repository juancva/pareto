import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const {
  mockInvoke,
  mockSignUp,
  mockRedeem,
  mockVerifyOtp,
  mockResend,
  mockUpdateUser,
  mockGetSession,
  mockPush,
  mockRefresh,
  mockRecordConsent,
  mockCheckShownTerms,
} = vi.hoisted(() => ({
  mockInvoke: vi.fn(),
  mockSignUp: vi.fn(),
  mockRedeem: vi.fn(),
  mockVerifyOtp: vi.fn(),
  mockResend: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockGetSession: vi.fn(),
  mockPush: vi.fn(),
  mockRefresh: vi.fn(),
  mockRecordConsent: vi.fn(),
  mockCheckShownTerms: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      signUp: mockSignUp,
      verifyOtp: mockVerifyOtp,
      resend: mockResend,
      updateUser: mockUpdateUser,
      getSession: mockGetSession,
    },
    functions: {
      invoke: (name: string, options: { body?: unknown }) =>
        name === "redeem-sign-up-code" ? mockRedeem(options.body) : mockInvoke(name, options),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  useSearchParams: () => new URLSearchParams("return-url=/portal/team"),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/auth/server-actions", () => ({
  checkShownTerms: mockCheckShownTerms,
  recordConsent: mockRecordConsent,
}));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { ERROR_TEXT } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { SignUpForm } from "@/components/auth/sign-up-form";

function submitSignUp(shownVersions: string | null = null) {
  const page = render(<SignUpForm shownVersions={shownVersions} />);
  if (shownVersions) fireEvent.click(screen.getByRole("checkbox"));
  fillAccount();
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  return page;
}

function fillAccount() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Str0ngPass!" } });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "Str0ngPass!" },
  });
}

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

describe("SignUpForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordConsent.mockResolvedValue({ data: null, error: null });
    mockCheckShownTerms.mockResolvedValue({ data: null, error: null });
    mockSignUp.mockResolvedValue({
      data: { user: { id: "new-user", identities: [{ id: "identity" }] }, session: null },
      error: null,
    });
  });

  it("asks for the welcome email when signing up also signs in, and moves on if it fails", async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error("function is down") });
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: "new-user", identities: [{ id: "identity" }] },
        session: { access_token: "jwt" },
      },
      error: null,
    });

    submitSignUp();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
    expect(screen.getByRole("button", { name: "Creating an account..." })).toBeDisabled();
    expect(mockInvoke).toHaveBeenCalledExactlyOnceWith("send-welcome-email", { timeout: 3_000 });
    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ message: "function is down" }),
        expect.objectContaining({ source: "sign-up.welcome-email" }),
      ),
    );
  });

  describe("when the terms are asked for", () => {
    const signedIn = {
      data: {
        user: { id: "new-user", identities: [{ id: "identity" }] },
        session: { access_token: "jwt" },
      },
      error: null,
    };

    beforeEach(() => {
      mockInvoke.mockResolvedValue({ data: null, error: null });
      mockSignUp.mockResolvedValue(signedIn);
    });

    it("sends the versions that the page showed, once", async () => {
      submitSignUp("3,2");
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2");
      expect(reportError).not.toHaveBeenCalled();
    });

    it("tells the server that no version was accepted when the form asked for no terms", async () => {
      submitSignUp(null);
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith(null);
      expect(reportError).not.toHaveBeenCalled();
    });

    it.each(["3,2", null])(
      "creates no account when the server says that %s is not what is published",
      async (shownVersions) => {
        mockCheckShownTerms.mockResolvedValue({ data: null, error: { code: "terms_changed" } });
        submitSignUp(shownVersions);

        expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.terms_changed);
        expect(mockCheckShownTerms).toHaveBeenCalledExactlyOnceWith(shownVersions);
        expect(mockRefresh).toHaveBeenCalledOnce();
        expect(mockSignUp).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
        expect(reportError).not.toHaveBeenCalled();
        if (shownVersions) {
          expect(screen.getByRole("checkbox")).not.toBeChecked();
          expect(screen.getByRole("checkbox")).toHaveAttribute("aria-required", "true");
        }
      },
    );

    it.each([
      ["answers with a failure", async () => ({ data: null, error: { code: "unexpected" } })],
      ["cannot be reached", () => Promise.reject(new Error("offline"))],
    ])("creates no account when the check %s", async (_case, answer) => {
      mockCheckShownTerms.mockImplementation(answer);
      submitSignUp("3,2");

      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.unexpected);
      expect(mockSignUp).not.toHaveBeenCalled();
      expect(mockRefresh).not.toHaveBeenCalled();
      expect(screen.getByRole("checkbox")).toBeChecked();
    });

    it.each([
      ["the session is gone", async () => ({ data: null, error: { code: "auth_required" } }), 1],
      ["the network fails", () => Promise.reject(new TypeError("Failed to fetch")), 1],
      [
        "the server already alerted",
        async () => ({ data: null, error: { code: "unexpected" } }),
        0,
      ],
    ])("lets the person in when the consent is lost because %s", async (_why, answer, alerts) => {
      mockRecordConsent.mockImplementation(answer);
      submitSignUp("3,2");
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
      await waitFor(() => expect(mockInvoke).toHaveBeenCalled());
      const sources = vi.mocked(reportError).mock.calls.map(([, details]) => details?.source);
      expect(sources.filter((source) => source === "sign-up.consent")).toHaveLength(alerts);
    });

    it.each([
      ["other terms are published", "3,2", "4,2"],
      ["the terms are published for the first time", null, "3,2"],
    ])(
      "asks again and keeps what was typed when %s while the form is open",
      async (_case, before, after) => {
        const { rerender } = render(<SignUpForm shownVersions={before} />);
        if (before) fireEvent.click(screen.getByRole("checkbox"));
        fillAccount();

        rerender(<SignUpForm shownVersions={after} />);
        expect(screen.getByRole("checkbox")).not.toBeChecked();
        expect(screen.getByLabelText("Email")).toHaveValue("new@example.test");
        expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
        expect(screen.getByLabelText("Confirm password")).toHaveValue("Str0ngPass!");
        fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(/must accept the terms/);
        expect(mockSignUp).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
        await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith(after));
      },
    );

    it("keeps the box ticked when a refresh brings the same terms", () => {
      const { rerender } = render(<SignUpForm shownVersions="3,2" />);
      fireEvent.click(screen.getByRole("checkbox"));
      rerender(<SignUpForm shownVersions="3,2" />);
      expect(screen.getByRole("checkbox")).toBeChecked();
    });

    it("sends the accepted terms when others are published while the account is being created", async () => {
      const signUp = Promise.withResolvers<typeof signedIn>();
      mockSignUp.mockReturnValue(signUp.promise);
      const { rerender } = render(<SignUpForm shownVersions="3,2" />);
      fireEvent.click(screen.getByRole("checkbox"));
      fillAccount();
      fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
      await waitFor(() => expect(mockSignUp).toHaveBeenCalledOnce());

      rerender(<SignUpForm shownVersions="4,2" />);
      signUp.resolve(signedIn);
      await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2"));
    });

    it("says why nothing happens when the person signs up without the box", async () => {
      render(<SignUpForm shownVersions="3,2" />);
      fillAccount();
      fireEvent.click(screen.getByRole("button", { name: "Sign up" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/must accept the terms/);
      expect(screen.getByRole("checkbox")).toHaveFocus();
      expect(mockCheckShownTerms).not.toHaveBeenCalled();
      expect(mockSignUp).not.toHaveBeenCalled();
    });
  });

  it("asks for no terms before both pages are published", async () => {
    submitSignUp(null);
    await screen.findByLabelText("Code");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(mockRecordConsent).not.toHaveBeenCalled();
  });

  it("shows the same screen for a new email and for one that has an account", async () => {
    const screenAfterSignUp = async (identities: { id: string }[]) => {
      mockSignUp.mockResolvedValue({
        data: { user: { id: "user", identities }, session: null },
        error: null,
      });
      const { container, unmount } = submitSignUp();
      await screen.findByLabelText("Code");
      const html = container.innerHTML.replaceAll(/_r_\w+_/g, "id");
      unmount();
      return html;
    };

    expect(await screenAfterSignUp([])).toBe(await screenAfterSignUp([{ id: "identity" }]));
  });

  it("marks a registered email when Supabase names it, as it does without confirmation", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError("User already registered", 422, "user_already_exists"),
    });

    submitSignUp();

    expect(await screen.findByText(ERROR_TEXT.email_exists)).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each(["email_address_invalid", "validation_failed"])(
    "marks the address that Supabase refuses with %s",
    async (code) => {
      mockSignUp.mockResolvedValue({
        data: { user: null, session: null },
        error: new AuthApiError("raw", 400, code),
      });
      submitSignUp();
      await waitFor(() => expect(screen.getByLabelText("Email")).toHaveFocus());
      expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    },
  );

  it("says when the address already got too many codes", async () => {
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: new AuthApiError("too_many_codes", 429, undefined),
    });
    submitSignUp();
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.too_many_codes);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("reports an account that could not be created, without the person's data", async () => {
    const failure = new AuthApiError("Database error saving new user", 500, "unexpected_failure");
    mockSignUp.mockResolvedValue({ data: { user: null, session: null }, error: failure });

    submitSignUp();

    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent("Database");
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      failure,
      expect.objectContaining({ source: "sign-up", providerCode: "unexpected_failure" }),
    );
    const context = vi.mocked(reportError).mock.calls[0]?.[1];
    expect(alert).toHaveTextContent(String(context?.reference));
    expect(JSON.stringify(context)).not.toMatch(/new@example|Str0ngPass/);
  });

  describe("when the email must be proved with a code", () => {
    const EXPIRED = new AuthApiError("Token has expired or is invalid", 403, "otp_expired");
    const answerOf = (status: string, token_hash: string | null = null) => ({
      data: { data: { status, token_hash }, error: null },
      error: null,
    });
    const OFFLINE = new AuthRetryableFetchError("Failed to fetch", 0);
    const WEAK = new AuthApiError("raw", 422, "weak_password");
    const HAS_A_PASSWORD = new AuthApiError("raw", 400, "current_password_required");
    const FORGOT_PASSWORD = "/forgot-password?return-url=%2Fportal%2Fteam";

    beforeEach(() => {
      mockInvoke.mockResolvedValue({ data: null, error: null });
      mockRedeem.mockResolvedValue(answerOf("ok", "real-token"));
      mockVerifyOtp.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
      mockGetSession.mockResolvedValue({
        data: { session: { user: { id: "new-user" } } },
        error: null,
      });
      mockUpdateUser.mockResolvedValue({ data: {}, error: null });
      mockResend.mockResolvedValue({ data: {}, error: null });
    });
    afterEach(() => vi.useRealTimers());

    const typeCode = (value: string) =>
      fireEvent.change(screen.getByLabelText("Code"), { target: { value } });
    const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));

    async function openCodeStep(shownVersions: string | null = null) {
      submitSignUp(shownVersions);
      await screen.findByLabelText("Code");
    }

    async function openPasswordStep(shownVersions: string | null = null) {
      await openCodeStep(shownVersions);
      typeCode("482913");
      confirm();
      await screen.findByRole("heading", { name: "One more step" });
    }
    const savePassword = () =>
      fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    const typePassword = (value: string) => {
      for (const label of ["Password", "Confirm password"]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
      }
    };

    async function waitForNewCode() {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await openCodeStep();
      for (let second = 0; second < 60; second += 1) {
        await act(() => vi.advanceTimersByTimeAsync(1_000));
      }
      return screen.getByRole("button", { name: "Send a new code" });
    }

    it("asks for the code on the same screen and says where it went", async () => {
      await openCodeStep("3,2");
      expect(screen.getAllByRole("status")[0]).toHaveTextContent("If new@example.test is new here");
      expect(screen.getByLabelText("Code")).toHaveAttribute("autocomplete", "one-time-code");
      expect(screen.getByLabelText("Code")).toHaveFocus();
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockRecordConsent).not.toHaveBeenCalled();
      expect(mockInvoke).not.toHaveBeenCalled();
    });

    it.each([
      ["log in", "/login"],
      ["reset your password", "/forgot-password"],
    ])(
      "lets the owner of an account %s and still reach the page they came for",
      async (name, path) => {
        await openCodeStep();
        expect(screen.getByRole("link", { name })).toHaveAttribute(
          "href",
          `${path}?return-url=%2Fportal%2Fteam`,
        );
      },
    );

    it("proves the email, then saves the password, the consent and the welcome email", async () => {
      await openCodeStep("3,2");
      typeCode("482913");
      confirm();

      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith("/portal/team"));
      expect(mockRedeem).toHaveBeenCalledExactlyOnceWith({
        email: "new@example.test",
        code: "482913",
      });
      expect(mockVerifyOtp).toHaveBeenCalledExactlyOnceWith({
        token_hash: "real-token",
        type: "signup",
      });
      expect(mockUpdateUser).toHaveBeenCalledExactlyOnceWith({ password: "Str0ngPass!" });
      expect(mockVerifyOtp).toHaveBeenCalledBefore(mockUpdateUser);
      expect(screen.getByRole("button", { name: "Confirming..." })).toBeDisabled();
      expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2");
      expect(mockInvoke).toHaveBeenCalledExactlyOnceWith("send-welcome-email", expect.anything());
      expect(reportError).not.toHaveBeenCalled();
    });

    it.each(["482 913", " 482913\n", "482-913", "4829135"])(
      "keeps the six digits of the pasted text %j",
      async (pasted) => {
        await openCodeStep();
        typeCode(pasted);
        expect(screen.getByLabelText("Code")).toHaveValue("482913");
      },
    );

    it("cannot be sent before it has six digits", async () => {
      await openCodeStep();
      typeCode("48291");
      expect(screen.getByRole("button", { name: "Confirm email" })).toBeDisabled();
      typeCode("482913");
      expect(screen.getByRole("button", { name: "Confirm email" })).toBeEnabled();
    });

    it("says that a code is wrong, saves nothing and lets the person try another", async () => {
      mockRedeem.mockResolvedValueOnce(answerOf("wrong_code"));
      await openCodeStep("3,2");
      typeCode("000000");
      confirm();

      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.wrong_code);
      expect(screen.getByLabelText("Code")).toHaveAttribute("aria-invalid", "true");
      expect(mockVerifyOtp).not.toHaveBeenCalled();
      expect(mockUpdateUser).not.toHaveBeenCalled();
      expect(mockRecordConsent).not.toHaveBeenCalled();
      expect(reportError).not.toHaveBeenCalled();

      typeCode("482913");
      await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
      confirm();
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/portal/team"));
    });

    it("says that a code is wrong when Supabase Auth has already spent its token", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: EXPIRED });
      await openCodeStep();
      typeCode("482913");
      confirm();
      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.wrong_code);
      expect(screen.getByLabelText("Code")).toBeEnabled();
    });

    it("cannot send the old code while a new one is on its way", async () => {
      mockResend.mockReturnValueOnce(new Promise(() => {}));
      const sendAgain = await waitForNewCode();
      typeCode("482913");
      fireEvent.click(sendAgain);
      expect(await screen.findByRole("button", { name: "Sending..." })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Confirm email" })).toBeDisabled();
    });

    it("closes the field when the code has no tries left, until a new one goes out", async () => {
      mockRedeem.mockResolvedValueOnce(answerOf("code_used_up"));
      mockResend.mockResolvedValueOnce({
        error: new AuthApiError("too_many_codes", 429, undefined),
      });
      const sendAgain = await waitForNewCode();
      typeCode("000000");
      confirm();

      expect(await screen.findByText(ERROR_TEXT.code_used_up)).toHaveAttribute("role", "alert");
      expect(screen.getByLabelText("Code")).toBeDisabled();
      expect(screen.getByRole("button", { name: "Confirm email" })).toBeDisabled();

      fireEvent.click(sendAgain);
      expect(await screen.findByText(ERROR_TEXT.too_many_codes)).toBeInTheDocument();
      expect(screen.getByText(ERROR_TEXT.code_used_up)).toBeInTheDocument();
      expect(screen.getByLabelText("Code")).toBeDisabled();
      expect(reportError).not.toHaveBeenCalled();

      fireEvent.click(await screen.findByRole("button", { name: "Send a new code" }));
      await waitFor(() => expect(screen.getByLabelText("Code")).toBeEnabled());
      expect(screen.getByLabelText("Code")).toHaveValue("");
      expect(screen.getByLabelText("Code")).toHaveFocus();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it.each([
      ["the code cannot be checked", mockRedeem],
      ["the session cannot be opened", mockVerifyOtp],
    ])("does not blame the code when %s", async (_case, call) => {
      call.mockResolvedValue({ data: { session: null }, error: OFFLINE });
      await openCodeStep();
      typeCode("482913");
      confirm();
      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.network);
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it.each([
      ["is empty", { data: null, error: null }],
      ["is not the agreed one", { data: { data: { status: "new" } }, error: null }],
    ])("does not blame the code when the answer %s", async (_case, answer) => {
      mockRedeem.mockResolvedValue(answer);
      await openCodeStep();
      typeCode("482913");
      confirm();
      expect(await screen.findByRole("alert")).toHaveTextContent(/^Something went wrong/);
      expect(screen.getByLabelText("Code")).not.toHaveAttribute("aria-invalid", "true");
      expect(reportError).toHaveBeenCalledOnce();
    });

    it("saves only the password again when it failed after a correct code", async () => {
      mockUpdateUser.mockResolvedValueOnce({ data: {}, error: OFFLINE });
      await openCodeStep("3,2");
      typeCode("482913");
      confirm();

      expect(await screen.findByRole("heading", { name: "One more step" })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.network);
      expect(screen.getByLabelText("Password")).toHaveFocus();
      expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
      expect(screen.getByLabelText("Confirm password")).toHaveValue("Str0ngPass!");
      expect(mockPush).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        OFFLINE,
        expect.objectContaining({ source: "sign-up.password" }),
      );

      savePassword();
      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith("/portal/team"));
      expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(mockUpdateUser).toHaveBeenCalledTimes(2);
      expect(mockUpdateUser).toHaveBeenLastCalledWith({ password: "Str0ngPass!" });
      expect(mockVerifyOtp).toHaveBeenCalledOnce();
      expect(mockRecordConsent).toHaveBeenCalledOnce();
      expect(mockInvoke).toHaveBeenCalledOnce();
    });

    it.each(["current_password_required", "same_password"])(
      "lets the person in when the password was saved but its answer was lost (%s)",
      async (code) => {
        mockUpdateUser
          .mockResolvedValueOnce({ data: {}, error: OFFLINE })
          .mockResolvedValueOnce({ data: {}, error: new AuthApiError("raw", 400, code) });
        await openCodeStep();
        typeCode("482913");
        confirm();
        await screen.findByRole("heading", { name: "One more step" });
        savePassword();
        await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith("/portal/team"));
      },
    );

    it("marks a refused first password and saves another one in its place", async () => {
      mockUpdateUser.mockResolvedValueOnce({ data: {}, error: WEAK });
      await openPasswordStep("3,2");

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.weak_password);
      expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByLabelText("Password")).toHaveFocus();
      expect(reportError).not.toHaveBeenCalled();

      typePassword("An0therPass!");
      savePassword();
      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith("/portal/team"));
      expect(mockUpdateUser).toHaveBeenLastCalledWith({ password: "An0therPass!" });
      expect(mockVerifyOtp).toHaveBeenCalledOnce();
      expect(mockRecordConsent).toHaveBeenCalledOnce();
      expect(mockInvoke).toHaveBeenCalledOnce();
    });

    it("never says that a password is saved when the account has a different one", async () => {
      mockUpdateUser
        .mockResolvedValueOnce({ data: {}, error: OFFLINE })
        .mockResolvedValueOnce({ data: {}, error: HAS_A_PASSWORD });
      await openPasswordStep();
      typePassword("An0therPass!");
      savePassword();
      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith(FORGOT_PASSWORD));
    });

    it.each([
      ["the refused password", FORGOT_PASSWORD, "Str0ngPass!"],
      ["the password whose answer was lost", "/portal/team", "An0therPass!"],
    ])("after a refusal and a lost answer, %s leads to %s", async (_which, page, last) => {
      mockUpdateUser
        .mockResolvedValueOnce({ data: {}, error: WEAK })
        .mockResolvedValueOnce({ data: {}, error: OFFLINE })
        .mockResolvedValueOnce({ data: {}, error: HAS_A_PASSWORD });
      await openPasswordStep();
      typePassword("An0therPass!");
      savePassword();
      expect(await screen.findByText(ERROR_TEXT.network)).toBeInTheDocument();
      typePassword(last);
      savePassword();
      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith(page));
    });

    it("sends the person to a new password when the account already had one", async () => {
      mockUpdateUser.mockResolvedValueOnce({ data: {}, error: HAS_A_PASSWORD });
      await openCodeStep();
      typeCode("482913");
      confirm();
      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith(FORGOT_PASSWORD));
    });

    it.each([
      ["another account was opened", { user: { id: "someone-else" } }],
      ["the session was closed", null],
    ])("never writes the password once %s in this browser", async (_case, session) => {
      mockUpdateUser.mockResolvedValueOnce({ data: {}, error: OFFLINE });
      await openCodeStep();
      typeCode("482913");
      confirm();
      await screen.findByRole("heading", { name: "One more step" });
      mockGetSession.mockResolvedValue({ data: { session }, error: null });
      savePassword();

      await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith(FORGOT_PASSWORD));
      expect(mockUpdateUser).toHaveBeenCalledOnce();
    });

    it("goes back to another email and keeps what was typed", async () => {
      await openCodeStep("3,2");
      fireEvent.click(screen.getByRole("button", { name: "Use a different email" }));
      expect(screen.getByLabelText("Email")).toHaveValue("new@example.test");
      expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
      expect(screen.getByRole("checkbox")).toBeChecked();
    });

    it("offers a new code only after a minute", async () => {
      await openCodeStep();
      expect(screen.getByText("Send a new code in 60s")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Send a new code" })).not.toBeInTheDocument();
    });

    it("sends a new code, empties the field and waits again", async () => {
      const sendAgain = await waitForNewCode();
      typeCode("111111");
      fireEvent.click(sendAgain);

      expect(await screen.findByText(/^If this address is new here/)).toHaveAttribute(
        "role",
        "status",
      );
      expect(mockResend).toHaveBeenCalledExactlyOnceWith({
        type: "signup",
        email: "new@example.test",
        options: { captchaToken: undefined },
      });
      expect(screen.getByLabelText("Code")).toHaveValue("");
      expect(screen.getByLabelText("Code")).toHaveFocus();
      expect(screen.getByText(/Send a new code in \d+s/)).toBeInTheDocument();
    });

    it("shows one problem at a time when a new code and then the code itself fail", async () => {
      mockResend.mockResolvedValue({ error: OFFLINE });
      mockRedeem.mockResolvedValue(answerOf("wrong_code"));
      fireEvent.click(await waitForNewCode());
      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.network);
      typeCode("000000");
      confirm();
      expect(await screen.findByText(ERROR_TEXT.wrong_code)).toBeInTheDocument();
      expect(screen.getAllByRole("alert")).toHaveLength(1);
    });

    it("says why a new code did not go out, and lets the person ask again", async () => {
      mockResend.mockResolvedValue({
        error: new AuthApiError("raw", 429, "over_email_send_rate_limit"),
      });
      fireEvent.click(await waitForNewCode());
      expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.email_rate_limited);
      expect(screen.queryByText(/we sent a new code/)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Send a new code" })).toBeEnabled();
    });
  });
});
