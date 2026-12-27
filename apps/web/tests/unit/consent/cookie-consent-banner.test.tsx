import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";

vi.mock("@/lib/consent", () => ({
  CONSENT_GRANTED_EVENT: "consent-granted",
  getConsentStatus: () => null,
  setConsentStatus: () => true,
  subscribeToConsentChanges: () => () => undefined,
}));

import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { EmailField } from "@/components/auth/email-field";
import { Form } from "@/components/ui/form";

function UntouchedForm() {
  const form = useForm({
    resolver: zodResolver(z.object({ email: z.string().min(1, "Email is required") })),
    mode: "onTouched",
    defaultValues: { email: "" },
  });
  return (
    <Form {...form}>
      <EmailField control={form.control} name="email" autoFocus />
    </Form>
  );
}

async function pressWithTheMouse(button: HTMLElement) {
  await act(async () => {
    const movesTheFocus = fireEvent.mouseDown(button);
    if (movesTheFocus) button.focus();
    fireEvent.mouseUp(button);
    fireEvent.click(button);
  });
}

beforeEach(() => {
  render(
    <>
      <UntouchedForm />
      <CookieConsentBanner />
    </>,
  );
});

it.each(["Accept", "Decline"])("%s leaves an untouched form as it was", async (answer) => {
  expect(screen.getByLabelText("Email")).toHaveFocus();
  await pressWithTheMouse(screen.getByRole("button", { name: answer }));

  expect(screen.queryByRole("region", { name: "Cookie consent" })).toBeNull();
  expect(screen.queryByText("Email is required")).toBeNull();
  expect(screen.getByLabelText("Email")).toHaveFocus();
});
