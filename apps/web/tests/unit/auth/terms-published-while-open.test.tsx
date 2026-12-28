import { Suspense, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

type Message = { event: string; payload: unknown };

type AuthListener = (event: string, session: unknown) => void;

const {
  published,
  topics,
  authListeners,
  router,
  refresh,
  mockSignUp,
  mockSignOut,
  mockRecordConsent,
  mockRedeem,
  mockVerifyOtp,
} = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_AUTH_PROVIDERS = "github";
  const refresh = vi.fn();
  return {
    published: { version: null as number | null },
    topics: new Map<
      string,
      { config: unknown; deliver: (message: { event: string; payload: unknown }) => void }
    >(),
    authListeners: new Set<(event: string, session: unknown) => void>(),
    router: { refresh, push: vi.fn() },
    refresh,
    mockSignUp: vi.fn(),
    mockSignOut: vi.fn(),
    mockRecordConsent: vi.fn(),
    mockRedeem: vi.fn(),
    mockVerifyOtp: vi.fn(),
  };
});

vi.mock("@repo/db", () => ({
  forgetRealtimeUser: vi.fn(),
  createClient: () => ({
    channel: (name: string, config: unknown) => {
      const channel = {
        name,
        on: (type: string, _filter: unknown, deliver: (message: Message) => void) => {
          if (type === "broadcast") topics.set(name, { config, deliver });
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: ({ name }: { name: string }) => topics.delete(name),
    rpc: async () => ({ data: [], error: null }),
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: {
      signUp: mockSignUp,
      signOut: mockSignOut,
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: (listener: AuthListener) => {
        authListeners.add(listener);
        const unsubscribe = () => authListeners.delete(listener);
        return { data: { subscription: { unsubscribe } } };
      },
    },
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/redeem-confirm-link", () => ({ redeemConfirmLink: mockRedeem }));
vi.mock("@/lib/auth/server-actions", () => ({
  recordConsent: mockRecordConsent,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { verifyOtp: mockVerifyOtp, getUser: async () => ({ data: { user: null } }) },
  }),
}));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({ supportEmail: "a@example.test", magicLinkEnabled: false }),
}));
vi.mock("@/lib/legal/get-legal-page", () => {
  const readPage = async () => (published.version === null ? null : { version: published.version });
  return { getLegalPage: readPage, readLegalPage: readPage };
});
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: ReactNode }) => children,
}));

import ConfirmPage from "@/app/(auth)/confirm/page";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import AuthLayout from "@/app/(auth)/layout";
import LoginPage from "@/app/(auth)/login/page";
import LogoutPage from "@/app/(auth)/logout/page";
import SignUpPage from "@/app/(auth)/sign-up/page";
import UpdatePasswordPage from "@/app/(auth)/update-password/page";
import { QueryProvider } from "@/components/providers/query-provider";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const pagesWithTerms: Record<string, () => ReactNode | Promise<ReactNode>> = {
  "/sign-up": SignUpPage,
  "/login": LoginPage,
  "/confirm": () =>
    ConfirmPage({
      searchParams: Promise.resolve({ token_hash: "hash", type: "invite" }),
    }),
};

async function open(path: string) {
  await openPage(pagesWithTerms[path]!);
}

async function openPage(load: () => ReactNode | Promise<ReactNode>) {
  const draw = async () => (
    <QueryProvider>
      <AuthLayout>
        <Suspense>{await load()}</Suspense>
      </AuthLayout>
    </QueryProvider>
  );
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
  topics.get("public")?.deliver({ event: "table_changed", payload: { table: "legal_pages" } });
  await vi.advanceTimersByTimeAsync(1_000);
  vi.useRealTimers();
}

const emitAuthEvent = (event: string, session: unknown) =>
  act(async () => authListeners.forEach((listener) => listener(event, session)));

beforeEach(() => {
  vi.clearAllMocks();
  topics.clear();
  published.version = null;
  vi.stubGlobal("fetch", async () => new Response(null));
  mockRecordConsent.mockResolvedValue({ data: null, error: null });
  mockSignUp.mockResolvedValue({
    data: { user: { id: "new", identities: [{ id: "identity" }] }, session: { access_token: "j" } },
    error: null,
  });
});
afterEach(() => vi.useRealTimers());

it.each(Object.keys(pagesWithTerms))(
  "%s asks for the terms that are published while it is open",
  async (path) => {
    await open(path);
    expect(screen.queryByRole("link", { name: /terms of service/i })).not.toBeInTheDocument();

    await publish(1);

    expect(await screen.findAllByRole("link", { name: /terms of service/i })).not.toHaveLength(0);
    expect(refresh).toHaveBeenCalledOnce();
    expect(topics.get("public")?.config).toMatchObject({
      config: { private: true },
    });
  },
);

it("keeps what was typed on /sign-up, asks for each new version and records the last one", async () => {
  await open("/sign-up");
  const typed = {
    Email: "new@example.test",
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
  for (const [label, value] of Object.entries(typed)) {
    expect(screen.getByLabelText(label)).toHaveValue(value);
  }

  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("2,2"));
});

it("creates no account on terms that changed unheard, shows the new ones and then lets the person in", async () => {
  published.version = 1;
  await open("/sign-up");
  for (const [label, value] of [
    ["Email", "new@example.test"],
    ["Password", "Str0ngPass!"],
    ["Confirm password", "Str0ngPass!"],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("checkbox"));
  published.version = 2;

  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  await waitFor(() =>
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toContain(
      "The terms changed while this page was open. Read them before you continue.",
    ),
  );
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
  expect(mockSignUp).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  await waitFor(() => expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("2,2"));
  expect(mockSignUp).toHaveBeenCalledOnce();
});

it.each(["/confirm", "/login"])(
  "%s says that the terms changed after it showed them",
  async (path) => {
    published.version = 1;
    await open(path);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await publish(2);

    expect(screen.getByRole("status")).toHaveTextContent(
      "The terms changed while this page was open. Read them before you continue.",
    );
  },
);

it("does not use the one-time code of /confirm when it refreshes", async () => {
  await open("/confirm");
  await publish(1);
  expect(refresh).toHaveBeenCalledOnce();
  expect(mockVerifyOtp).not.toHaveBeenCalled();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it("does not confirm twice when /confirm refreshes after the click", async () => {
  mockRedeem.mockResolvedValue({ otherAddressPending: true });
  await open("/confirm");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Accept invitation" })));
  await publish(1);
  expect(refresh).toHaveBeenCalledOnce();
  expect(mockRedeem).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent(/This address is confirmed/);
});

it("still hears a publication on a page where the session ended, and ends it once", async () => {
  const requestLogout = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", (url: string) =>
    url === "/favicon.ico" ? new Response(null) : requestLogout(),
  );
  mockSignOut.mockImplementation(async () => {
    await emitAuthEvent("SIGNED_OUT", null);
    return { error: null };
  });
  await openPage(() => <LogoutPage />);
  await waitFor(() => expect(router.push).toHaveBeenCalledExactlyOnceWith("/login"));
  refresh.mockClear();

  await publish(1);

  expect(refresh).toHaveBeenCalledOnce();
  expect(requestLogout).toHaveBeenCalledOnce();
  expect(mockSignOut).toHaveBeenCalledOnce();
  expect(router.push).toHaveBeenCalledOnce();
});

it("keeps the email typed on /forgot-password", async () => {
  await openPage(() => <ForgotPasswordPage />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "me@example.test" } });

  await publish(1);

  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Email")).toHaveValue("me@example.test");
});

it("keeps /update-password unlocked when the browser already removed the code from the address", async () => {
  const addressParams: { code?: string } = { code: "one-time" };
  await openPage(() => UpdatePasswordPage({ searchParams: Promise.resolve({ ...addressParams }) }));
  await emitAuthEvent("SIGNED_IN", { access_token: "recovery", user: { id: "ada" } });
  const typed = { target: { value: "Str0ngPass!" } };
  fireEvent.change(await screen.findByLabelText("New password"), typed);
  delete addressParams.code;

  await publish(1);

  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("New password")).toHaveValue("Str0ngPass!");
  expect(screen.getByLabelText("New password")).toBeEnabled();
});
