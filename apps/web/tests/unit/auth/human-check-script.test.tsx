import { afterEach, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { useHumanCheck } from "@/lib/auth/use-human-check";

function AuthForm() {
  return useHumanCheck().humanCheck;
}

afterEach(() => {
  vi.unstubAllEnvs();
  delete window.turnstile;
});

it("starts in every form the person opens while the script still loads", async () => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
  const renderWidget = vi.fn(() => "widget");

  render(<AuthForm />).unmount();
  render(<AuthForm />).unmount();
  render(<AuthForm />);
  const scripts = document.querySelectorAll("script[src*=turnstile]");
  expect(scripts).toHaveLength(1);

  window.turnstile = { render: renderWidget, remove: vi.fn() };
  await act(async () => scripts[0]!.dispatchEvent(new Event("load")));
  expect(renderWidget).toHaveBeenCalledTimes(1);
});
