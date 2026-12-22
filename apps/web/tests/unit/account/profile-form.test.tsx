import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { mockRpc, mockUploadAvatar } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockUploadAvatar: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: mockRpc,
    auth: {
      getClaims: () => Promise.resolve({ data: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@repo/storage", () => ({ uploadAvatar: mockUploadAvatar }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "@/components/ui/sonner";
import { ProfileForm } from "@/components/account/profile-form";

const PROFILE = {
  id: "u1",
  email: "maria@example.com",
  first_name: "Maria",
  last_name: "Garcia",
  avatar_url: null,
  app_role: "standard",
  org_role: "member",
  theme_preference: "light",
};

type Answer = { data: unknown; error: unknown };
let answers: Record<string, () => Answer>;

function openForm() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProfileForm />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  answers = {
    get_my_profile: () => ({ data: PROFILE, error: null }),
    update_my_profile: () => ({ data: null, error: null }),
  };
  mockRpc.mockImplementation((name: string) => Promise.resolve(answers[name]()));
});

describe("ProfileForm when the profile does not load", () => {
  it.each([
    ["the request fails", { data: null, error: { code: "XX000", message: "raw" } }],
    ["there is no profile", { data: null, error: null }],
  ])("shows an error with Retry when %s, and the form after it works", async (_when, answer) => {
    answers.get_my_profile = () => answer;
    openForm();

    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent("raw");
    expect(screen.queryByText("Loading profile")).not.toBeInTheDocument();

    answers.get_my_profile = () => ({ data: PROFILE, error: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("First name")).toHaveValue("Maria");
  });
});

describe("ProfileForm save", () => {
  async function rename(name: string) {
    openForm();
    fireEvent.change(await screen.findByLabelText("First name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  }

  it("saves the names", async () => {
    await rename("Ana");
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({ p_first_name: "Ana", p_last_name: "Garcia" }),
    );
  });

  it("marks a name that is too short, without calling the server", async () => {
    await rename("A");
    expect(await screen.findByText(/at least 2 characters/)).toBeInTheDocument();
    expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
  });

  it("shows why the save failed and keeps what the person wrote", async () => {
    answers.update_my_profile = () => ({ data: null, error: { code: "22023", message: "raw" } });
    await rename("Ana");
    expect(await screen.findByText(/invalid input/i)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
  });
});
