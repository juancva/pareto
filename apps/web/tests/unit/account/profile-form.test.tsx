import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { mockRpc, mockUploadAvatar, mockRemoveUnusedAvatars, mockRemoveUnsavedAvatar } = vi.hoisted(
  () => ({
    mockRpc: vi.fn(),
    mockUploadAvatar: vi.fn(),
    mockRemoveUnusedAvatars: vi.fn(),
    mockRemoveUnsavedAvatar: vi.fn(),
  }),
);

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) =>
      name === "get_my_actor_id"
        ? Promise.resolve({ data: null, error: null })
        : mockRpc(name, args),
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }),
      }),
    },
    auth: {
      getClaims: () => Promise.resolve({ data: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@repo/storage", () => ({
  uploadAvatar: mockUploadAvatar,
  removeUnusedAvatars: mockRemoveUnusedAvatars,
  removeUnsavedAvatar: mockRemoveUnsavedAvatar,
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { profileKeys } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import { ProfileForm } from "@/components/account/profile-form";
import { RAW_PROFILE } from "../../utils/raw-profile";

const PROFILE = {
  ...RAW_PROFILE,
  id: "u1",
  email: "maria@example.test",
  first_name: "Maria",
  last_name: "Garcia",
};

const SAVED_AT = "2026-02-02T00:00:00Z";

type Answer = { data: unknown; error: unknown };
let answers: Record<string, () => Answer>;

function openForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ProfileForm />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
  answers = {
    get_my_profile: () => ({ data: PROFILE, error: null }),
    update_my_profile: () => ({ data: PROFILE, error: null }),
  };
  mockRpc.mockImplementation((name: string) => Promise.resolve(answers[name]?.()));
});

describe("ProfileForm when the profile does not load", () => {
  it.each([
    ["the request fails", { data: null, error: { code: "XX000", message: "raw" } }],
    ["there is no profile", { data: null, error: null }],
  ])(
    "shows an error with Try again when %s, and the form after it works",
    async (_when, answer) => {
      answers.get_my_profile = () => answer;
      openForm();

      const alert = await screen.findByRole("alert");
      expect(alert).not.toHaveTextContent("raw");
      expect(screen.queryByText("Loading profile")).not.toBeInTheDocument();

      answers.get_my_profile = () => ({ data: PROFILE, error: null });
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByLabelText("First name")).toHaveValue("Maria");
    },
  );
});

it("keeps unsaved text when the profile changes elsewhere, and updates the untouched field", async () => {
  const client = openForm();
  fireEvent.change(await screen.findByLabelText("First name"), { target: { value: "Ana" } });

  const changed = { ...PROFILE, first_name: "Mia", last_name: "Lopez", updated_at: "later" };
  answers.get_my_profile = () => ({ data: changed, error: null });
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));

  await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));
  expect(screen.getByLabelText("First name")).toHaveValue("Ana");
  expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
});

it("follows the server again once an edit is undone", async () => {
  const client = openForm();
  const firstName = await screen.findByLabelText("First name");
  fireEvent.change(firstName, { target: { value: "Ana" } });
  fireEvent.change(firstName, { target: { value: "Maria" } });
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();

  answers.get_my_profile = () => ({ data: { ...PROFILE, first_name: "Mia" }, error: null });
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  await waitFor(() => expect(firstName).toHaveValue("Mia"));
});

it("keeps the draft when a refresh fails, says so and offers to retry", async () => {
  const client = openForm();
  fireEvent.change(await screen.findByLabelText("First name"), { target: { value: "Ana" } });
  answers.get_my_profile = () => ({ data: null, error: { code: "XX000", message: "raw" } });
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  expect(await screen.findByText(/^Could not refresh your profile/)).toBeVisible();
  expect(screen.getByLabelText("First name")).toHaveValue("Ana");

  answers.get_my_profile = () => ({ data: { ...PROFILE, last_name: "Lopez" }, error: null });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));
  expect(screen.queryByText(/^Could not refresh/)).toBeNull();
  expect(screen.getByLabelText("First name")).toHaveValue("Ana");
});

describe("ProfileForm when the person keeps editing during a save", () => {
  let finishSave: () => void;

  beforeEach(() => {
    URL.createObjectURL = vi.fn((file) => `blob:${(file as File).name}`);
    URL.revokeObjectURL = vi.fn();
    mockRemoveUnusedAvatars.mockResolvedValue(undefined);
    mockRpc.mockImplementation((name: string) =>
      name === "update_my_profile"
        ? new Promise(
            (resolve) =>
              (finishSave = () =>
                resolve({ data: { ...PROFILE, updated_at: SAVED_AT }, error: null })),
          )
        : Promise.resolve(answers[name]?.()),
    );
  });

  const choosePhoto = (name: string) =>
    fireEvent.change(document.querySelector("input[type=file]")!, {
      target: { files: [new File(["x"], name, { type: "image/png" })] },
    });
  const typeFirstName = (value: string) =>
    fireEvent.change(screen.getByLabelText("First name"), { target: { value } });
  const pressSave = () => fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  const savesSent = () => mockRpc.mock.calls.filter(([name]) => name === "update_my_profile");

  it("keeps the new text as an unsaved change that can be saved", async () => {
    openForm();
    await screen.findByLabelText("First name");
    typeFirstName("Ana");
    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(1));
    typeFirstName("Ana Maria");

    answers.get_my_profile = () => ({ data: { ...PROFILE, first_name: "Ana" }, error: null });
    await act(async () => finishSave());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("First name")).toHaveValue("Ana Maria");

    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(2));
    expect(savesSent()[1]?.[1]).toMatchObject({
      p_first_name: "Ana Maria",
      p_expected_updated_at: SAVED_AT,
    });
  });

  it("keeps the old name typed again during the save as an unsaved change", async () => {
    openForm();
    await screen.findByLabelText("First name");
    typeFirstName("Ana");
    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(1));
    typeFirstName("Maria");

    answers.get_my_profile = () => ({ data: { ...PROFILE, first_name: "Ana" }, error: null });
    await act(async () => finishSave());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("First name")).toHaveValue("Maria");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("shows the newer name that someone else saved before this save ended", async () => {
    const client = openForm();
    await screen.findByLabelText("First name");
    typeFirstName("Ana");
    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(1));

    const newer = { ...PROFILE, first_name: "Mia", last_name: "Lopez", updated_at: "later" };
    answers.get_my_profile = () => ({ data: newer, error: null });
    await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
    await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));
    await act(async () => finishSave());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("First name")).toHaveValue("Mia");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("shows the name it saved when the profile cannot be read again", async () => {
    openForm();
    await screen.findByLabelText("First name");
    typeFirstName("Ana");
    const saved = { ...PROFILE, first_name: "Ana", updated_at: SAVED_AT };
    answers.get_my_profile = () => ({ data: null, error: { code: "XX000", message: "raw" } });
    answers.update_my_profile = () => ({ data: saved, error: null });
    mockRpc.mockImplementation((name: string) => Promise.resolve(answers[name]?.()));
    pressSave();
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
  });

  it("uploads, in the next save, the photo chosen during the first one", async () => {
    mockUploadAvatar.mockImplementation(async (file: File) => `u1/${file.name}`);
    openForm();
    await screen.findByLabelText("First name");
    choosePhoto("one.png");
    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(1));
    choosePhoto("two.png");
    await act(async () => finishSave());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());

    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(2));
    expect(savesSent()[1]?.[1]).toMatchObject({ p_avatar_url: "u1/two.png" });
  });

  it("keeps showing the photo it will upload when the profile changes elsewhere", async () => {
    answers.get_my_profile = () => ({
      data: { ...PROFILE, avatar_url: "u1/old.webp" },
      error: null,
    });
    const client = openForm();
    await screen.findByLabelText("First name");
    choosePhoto("one.png");
    answers.get_my_profile = () => ({
      data: { ...PROFILE, last_name: "Lopez", avatar_url: "u1/old.webp", updated_at: "later" },
      error: null,
    });
    await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
    await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));

    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("shows the stored photo again once the chosen one is saved", async () => {
    mockUploadAvatar.mockResolvedValue("u1/new.webp");
    openForm();
    await screen.findByLabelText("First name");
    choosePhoto("one.png");
    pressSave();
    await waitFor(() => expect(savesSent()).toHaveLength(1));
    await act(async () => finishSave());
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:one.png"));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});

it("refuses to overwrite a newer profile, and loads it when the person asks", async () => {
  const client = openForm();
  fireEvent.change(await screen.findByLabelText("First name"), { target: { value: "Ana" } });
  const newer = { ...PROFILE, first_name: "Mia", last_name: "Lopez", updated_at: SAVED_AT };
  answers.get_my_profile = () => ({ data: newer, error: null });
  answers.update_my_profile = () => ({ data: null, error: { code: "40001", message: "raw" } });
  await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
  await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));

  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "Your profile changed somewhere else",
  );
  expect(mockRpc).toHaveBeenCalledWith(
    "update_my_profile",
    expect.objectContaining({ p_expected_updated_at: PROFILE.updated_at }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
  await waitFor(() => expect(screen.getByLabelText("First name")).toHaveValue("Mia"));
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
});

it("keeps the draft and offers no latest version when that version cannot be read", async () => {
  openForm();
  fireEvent.change(await screen.findByLabelText("First name"), { target: { value: "Ana" } });
  answers.get_my_profile = () => ({ data: null, error: { code: "42501", message: "raw" } });
  answers.update_my_profile = () => ({ data: null, error: { code: "40001", message: "raw" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  expect(await screen.findByText(/^You don't have permission/)).toBeVisible();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByLabelText("First name")).toHaveValue("Ana");
});

describe("ProfileForm save", () => {
  async function rename(name: string) {
    openForm();
    fireEvent.change(await screen.findByLabelText("First name"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  }

  it("writes only the name that changed", async () => {
    await rename("Ana");
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({ p_first_name: "Ana", p_last_name: undefined }),
    );
  });

  it("lets a person without a saved name write only one", async () => {
    answers.get_my_profile = () => ({
      data: { ...PROFILE, first_name: null, last_name: null },
      error: null,
    });
    await rename("Ana");
    expect(screen.getByLabelText("Last name")).not.toBeRequired();
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(mockRpc).toHaveBeenCalledWith(
      "update_my_profile",
      expect.objectContaining({ p_first_name: "Ana", p_last_name: undefined }),
    );
  });

  it.each(["A", "", "A "])("refuses the name '%s' without calling the server", async (name) => {
    await rename(name);
    expect(await screen.findByText(/at least 2 characters/)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveFocus();
    expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
  });

  it("stops refusing only the name that the person is fixing", async () => {
    openForm();
    const firstName = await screen.findByLabelText("First name");
    const lastName = screen.getByLabelText("Last name");
    fireEvent.change(firstName, { target: { value: "A" } });
    fireEvent.change(lastName, { target: { value: "B" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(firstName).toBeInvalid();
    expect(lastName).toBeInvalid();

    fireEvent.change(firstName, { target: { value: "An" } });
    expect(firstName).toBeValid();
    expect(lastName).toBeInvalid();
  });

  it("writes nothing when only spaces were added around the saved name", async () => {
    await rename(" Maria ");
    await waitFor(() => expect(screen.getByLabelText("First name")).toHaveValue("Maria"));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows why the save failed and keeps what the person wrote", async () => {
    answers.update_my_profile = () => ({ data: null, error: { code: "22023", message: "raw" } });
    await rename("Ana");
    expect(await screen.findByText(/invalid input/i)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
  });

  it("removes the stored photo once the profile has none", async () => {
    mockRemoveUnusedAvatars.mockResolvedValue(undefined);
    answers.get_my_profile = () => ({
      data: { ...PROFILE, avatar_url: "u1/old.webp" },
      error: null,
    });
    openForm();
    fireEvent.click(await screen.findByRole("button", { name: /remove/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(mockRemoveUnusedAvatars).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        userId: "u1",
        savedPath: null,
        replacedUrl: expect.stringContaining("u1/old.webp"),
      }),
    );
  });

  describe("with a new photo", () => {
    async function savePhoto() {
      URL.createObjectURL = vi.fn(() => "blob:preview");
      URL.revokeObjectURL = vi.fn();
      mockUploadAvatar.mockResolvedValue("u1/new.webp");
      mockRemoveUnusedAvatars.mockResolvedValue(undefined);
      mockRemoveUnsavedAvatar.mockResolvedValue(undefined);
      openForm();
      await screen.findByLabelText("First name");
      const photo = new File(["x"], "face.png", { type: "image/png" });
      fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [photo] } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    }

    it("saves only the photo of a person without a saved name", async () => {
      answers.get_my_profile = () => ({
        data: { ...PROFILE, first_name: null, last_name: null },
        error: null,
      });
      await savePhoto();
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(mockRpc).toHaveBeenCalledWith(
        "update_my_profile",
        expect.objectContaining({
          p_avatar_url: "u1/new.webp",
          p_first_name: undefined,
          p_last_name: undefined,
        }),
      );
    });

    it("removes the old photo only once the profile points at the new one", async () => {
      await savePhoto();
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(mockRpc).toHaveBeenCalledWith(
        "update_my_profile",
        expect.objectContaining({ p_avatar_url: "u1/new.webp" }),
      );
      expect(mockRemoveUnusedAvatars).toHaveBeenCalledExactlyOnceWith({
        userId: "u1",
        savedPath: "u1/new.webp",
        replacedUrl: null,
        readSavedUrl: expect.any(Function),
      });
      expect(mockRemoveUnsavedAvatar).not.toHaveBeenCalled();

      const { readSavedUrl } = mockRemoveUnusedAvatars.mock.calls[0]?.[0];
      answers.get_my_profile = () => ({
        data: { ...PROFILE, avatar_url: "u1/new.webp" },
        error: null,
      });
      expect(await readSavedUrl()).toMatch(/\/u1\/new\.webp$/);
      answers.get_my_profile = () => ({ data: null, error: { code: "XX000", message: "raw" } });
      await expect(readSavedUrl()).rejects.toMatchObject({ code: "unexpected" });
      answers.get_my_profile = () => ({ data: null, error: null });
      await expect(readSavedUrl()).rejects.toMatchObject({ code: "not_found" });
    });

    it("keeps the current photo and removes the new one when the profile is not saved", async () => {
      answers.update_my_profile = () => ({ data: null, error: { code: "22023", message: "raw" } });
      await savePhoto();
      expect(await screen.findByText(/invalid input/i)).toBeInTheDocument();
      expect(mockRemoveUnusedAvatars).not.toHaveBeenCalled();
      expect(mockRemoveUnsavedAvatar).toHaveBeenCalledExactlyOnceWith(
        "u1/new.webp",
        expect.any(Function),
      );
    });

    it("counts as saved even if the old photo cannot be removed", async () => {
      await savePhoto();
      mockRemoveUnusedAvatars.mockRejectedValue(new Error("storage is down"));
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });
});
