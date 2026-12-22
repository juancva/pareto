import { Suspense, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

type Message = { event: string };

const { published, topics, refresh, mockSignUp, mockRecordConsent, mockConfirm, mockVerifyOtp } =
  vi.hoisted(() => {
    process.env.NEXT_PUBLIC_AUTH_PROVIDERS = "github";
    return {
      published: { version: null as number | null },
      topics: new Map<string, { config: unknown; deliver: (message: { event: string }) => void }>(),
      refresh: vi.fn(),
      mockSignUp: vi.fn(),
      mockRecordConsent: vi.fn(),
      mockConfirm: vi.fn(),
      mockVerifyOtp: vi.fn(),
    };
  });

vi.mock("@repo/db", () => ({
  createClient: () => ({
    channel: (name: string, config: unknown) => {
      const channel = {
        on: (_type: string, _filter: unknown, deliver: (message: Message) => void) => {
          topics.set(name, { config, deliver });
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: vi.fn(),
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: {
      signUp: mockSignUp,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/confirm-action", () => ({ confirmEmailLinkAction: mockConfirm }));
vi.mock("@/lib/auth/server-actions", () => ({
  recordConsent: mockRecordConsent,
  logAuthEvent: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { verifyOtp: mockVerifyOtp, getUser: async () => ({ data: { user: null } }) },
  }),
}));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({ supportEmail: "a@example.com", magicLinkEnabled: false }),
}));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: async () => (published.version === null ? null : { version: published.version }),
  readLegalPage: vi.fn(),
}));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: ReactNode }) => children,
}));

import ConfirmPage from "@/app/(auth)/confirm/page";
import ErrorPage from "@/app/(auth)/error/page";
import LoginPage from "@/app/(auth)/login/page";
import SignUpPage from "@/app/(auth)/sign-up/page";
import SignUpSuccessPage from "@/app/(auth)/sign-up-success/page";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const pages: Record<string, () => ReactNode | Promise<ReactNode>> = {
  "/sign-up": SignUpPage,
  "/login": LoginPage,
  "/confirm": () =>
    ConfirmPage({
      searchParams: Promise.resolve({ token_hash: "hash", type: "signup", consent: "1" }),
    }),
  "/sign-up-success": SignUpSuccessPage,
  "/error": () => ErrorPage({ searchParams: Promise.resolve({ reason: "confirmation-expired" }) }),
};

async function open(path: string) {
  const load = pages[path]!;
  const draw = async () => <Suspense>{await load()}</Suspense>;
  const first = await draw();
  const { rerender } = await act(async () => render(first));
  refresh.mockImplementation(async () => {
    const next = await draw();
    await act(async () => rerender(next));
  });
}

async function publish(version: number) {
  published.version = version;
  vi.useFakeTimers();
  topics.get("legal-pages-updates")?.deliver({ event: "legal_page_changed" });
  await vi.advanceTimersByTimeAsync(1_000);
  vi.useRealTimers();
}

beforeEach(() => {
  vi.clearAllMocks();
  topics.clear();
  published.version = null;
  mockRecordConsent.mockResolvedValue({ data: null, error: null });
  mockSignUp.mockResolvedValue({
    data: { user: { id: "new", identities: [{ id: "identity" }] }, session: { access_token: "j" } },
    error: null,
  });
});
afterEach(() => vi.useRealTimers());

it.each(Object.keys(pages))(
  "%s asks for the terms that are published while it is open",
  async (path) => {
    await open(path);
    expect(screen.queryByRole("link", { name: /terms of service/i })).not.toBeInTheDocument();

    await publish(1);

    expect(await screen.findAllByRole("link", { name: /terms of service/i })).not.toHaveLength(0);
    expect(refresh).toHaveBeenCalledOnce();
    expect(topics.get("legal-pages-updates")?.config).toEqual({ config: { private: true } });
  },
);

it("keeps what was typed on /sign-up, asks for each new version and records the last one", async () => {
  await open("/sign-up");
  const typed = {
    Email: "new@example.com",
    Password: "Str0ngPass!",
    "Confirm password": "Str0ngPass!",
  };
  for (const [label, value] of Object.entries(typed)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }

  await publish(1);
  fireEvent.click(await screen.findByRole("checkbox"));
  await publish(2);
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Sign up" })).toBeDisabled();
  for (const [label, value] of Object.entries(typed)) {
    expect(screen.getByLabelText(label)).toHaveValue(value);
  }

  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("2,2"));
});

it("does not use the one-time code of /confirm when it refreshes", async () => {
  await open("/confirm");
  await publish(1);
  expect(refresh).toHaveBeenCalledOnce();
  expect(mockVerifyOtp).not.toHaveBeenCalled();
  expect(mockConfirm).not.toHaveBeenCalled();
});

it("does not confirm twice when /confirm refreshes after the click", async () => {
  mockConfirm.mockResolvedValue({ otherAddressPending: true });
  await open("/confirm");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm email" })));
  await publish(1);
  expect(refresh).toHaveBeenCalledOnce();
  expect(mockConfirm).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent(/This address is confirmed/);
});
