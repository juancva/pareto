import { beforeEach, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ThemePreference } from "@repo/types/auth";

const { rpc, setTheme } = vi.hoisted(() => ({ rpc: vi.fn(), setTheme: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("next-themes", () => ({ useTheme: () => ({ setTheme }) }));

import { profileKeys, useUpdateTheme } from "@repo/hooks";
import { ThemeSync } from "@/components/theme-sync";
import { RAW_PROFILE } from "../../utils/raw-profile";

let saved: ThemePreference;
let answerSave: (reply: { data: unknown; error: unknown }) => void;
let choose: (theme: ThemePreference) => void;
let client: QueryClient;

const reply = () => ({ data: { ...RAW_PROFILE, theme_preference: saved }, error: null });
const readAgain = () =>
  act(async () => {
    await client.invalidateQueries({ queryKey: profileKeys.mine() });
    await new Promise((resolve) => setTimeout(resolve));
  });
const applied = () => setTheme.mock.calls.map(([theme]) => theme);

beforeEach(async () => {
  vi.clearAllMocks();
  saved = "light";
  rpc.mockImplementation((name: string) =>
    name === "update_my_profile"
      ? new Promise((resolve) => (answerSave = resolve))
      : Promise.resolve(reply()),
  );
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(useUpdateTheme, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <ThemeSync />
        {children}
      </QueryClientProvider>
    ),
  });
  choose = result.current.mutate;
  await waitFor(() => expect(applied()).toEqual(["light"]));
});

const askToSave = async (theme: ThemePreference) => {
  act(() => choose(theme));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("update_my_profile", expect.objectContaining({})),
  );
};

it("follows each later change of the saved preference, and only a change", async () => {
  saved = "dark";
  await readAgain();
  await waitFor(() => expect(applied()).toEqual(["light", "dark"]));
  await readAgain();
  saved = "system";
  await readAgain();
  await waitFor(() => expect(applied()).toEqual(["light", "dark", "system"]));
});

it("does not undo a choice while it is saved, nor after its save failed", async () => {
  await askToSave("dark");
  saved = "system";
  await readAgain();
  expect(applied()).toEqual(["light"]);

  await act(async () => answerSave({ data: null, error: { code: "PGRST000", message: "down" } }));
  await waitFor(() => expect(client.isMutating()).toBe(0));
  await readAgain();
  expect(applied()).toEqual(["light"]);

  saved = "light";
  await readAgain();
  await waitFor(() => expect(applied()).toEqual(["light", "light"]));
});
