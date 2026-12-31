import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { auth } = vi.hoisted(() => {
  const user = { id: "user-1" };
  return {
    auth: {
      signUp: vi.fn(),
      updateUser: vi.fn(),
      signInWithPassword: async () => ({ error: null }),
      getSession: async () => ({ data: { session: { user } }, error: null }),
      onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
        listener("PASSWORD_RECOVERY", { user });
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  };
});

vi.mock("@repo/db", () => ({ createClient: () => ({ auth }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/auth/server-actions", () => ({
  checkShownTerms: async () => ({ data: null, error: null }),
}));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { UpdatePasswordForm } from "@/components/auth/update-password-form";

const PASSWORD = "Str0ngPass!";
const MISMATCH = "Passwords do not match";

const field = (label: string) => screen.getByLabelText(label);
const type = (label: string, value: string) =>
  act(async () => {
    fireEvent.change(field(label), { target: { value } });
  });

const signUp = <SignUpForm shownVersions={null} />;
const reset = <UpdatePasswordForm />;
const change = <ChangePasswordDialog email="maria@example.test" onClose={vi.fn()} />;

const FORMS = [
  {
    name: "sign-up",
    form: signUp,
    label: "Password",
    submit: "Sign up",
    code: "weak_password",
    others: [["Email", "new@example.test"]],
  },
  {
    name: "reset",
    form: reset,
    label: "New password",
    submit: "Save new password",
    code: "same_password",
    others: [],
  },
  {
    name: "change",
    form: change,
    label: "New password",
    submit: "Update password",
    code: "weak_password",
    others: [["Current password", "OldPassw0rd"]],
  },
];

describe.each(FORMS)(
  "a new password at the $name form",
  ({ form, label, submit, others, code }) => {
    const confirmation = `Confirm ${label.toLowerCase()}`;

    it(`marks and focuses it on ${code}`, async () => {
      const refused = { data: {}, error: new AuthApiError("raw", 422, code) };
      auth.signUp.mockResolvedValue(refused);
      auth.updateUser.mockResolvedValue(refused);
      render(form);
      for (const [name = "", value = ""] of others) await type(name, value);
      await type(label, PASSWORD);
      await type(confirmation, PASSWORD);
      fireEvent.click(screen.getByRole("button", { name: submit }));

      await waitFor(() => expect(field(label)).toHaveAttribute("aria-invalid", "true"));
      expect(field(label)).toHaveFocus();
      expect(screen.getAllByRole("alert")).toHaveLength(1);
    });
  },
);

it("checks the repeated password again whenever the first one changes", async () => {
  render(reset);
  await type("New password", PASSWORD);
  await type("Confirm new password", PASSWORD);
  await type("New password", `${PASSWORD}2`);
  expect(await screen.findByText(MISMATCH)).toBeInTheDocument();

  await type("New password", PASSWORD);
  await waitFor(() => expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument());
});

it("does not ask for the repeated password before the person gets to it", async () => {
  render(reset);
  await type("New password", PASSWORD);
  await act(async () => {
    fireEvent.blur(field("New password"));
  });
  await type("New password", `${PASSWORD}2`);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("accepts the new password once the current one stops being the same", async () => {
  render(change);
  await type("Current password", PASSWORD);
  await type("New password", PASSWORD);
  await act(async () => {
    fireEvent.blur(field("New password"));
  });
  expect(await screen.findByText(/must be different/)).toBeInTheDocument();

  await type("Current password", "OldPassw0rd");
  await waitFor(() => expect(screen.queryByText(/must be different/)).not.toBeInTheDocument());
});

it("keeps the refusal of the server while only the current password changes", async () => {
  auth.updateUser.mockResolvedValue({ error: new AuthApiError("raw", 422, "weak_password") });
  render(change);
  await type("Current password", "OldPassw0rd");
  await type("New password", PASSWORD);
  await type("Confirm new password", PASSWORD);
  fireEvent.click(screen.getByRole("button", { name: "Update password" }));
  await waitFor(() => expect(field("New password")).toHaveAttribute("aria-invalid", "true"));

  await type("Current password", "OldPassw0rd2");
  expect(field("New password")).toHaveAttribute("aria-invalid", "true");
});
