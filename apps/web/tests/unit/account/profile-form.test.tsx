import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { mockRpc, mockUploadAvatar, mockRemoveFiles } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockUploadAvatar: vi.fn(),
  mockRemoveFiles: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) =>
      name === "get_my_actor_id"
        ? Promise.resolve({ data: null, error: null })
        : mockRpc(name, args),
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }),
        list: async () => ({
          data: ["old.webp", "new.webp"].map((name) => ({ name, created_at: null })),
          error: null,
        }),
        remove: mockRemoveFiles,
      }),
    },
    auth: {
      getClaims: () => Promise.resolve({ data: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@repo/storage", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  uploadAvatar: mockUploadAvatar,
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
    expect(savesSent()[0]?.[1]).toMatchObject({ p_first_name: "Ana", p_last_name: undefined });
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
    const client = openForm();
    await screen.findByLabelText("First name");
    choosePhoto("one.png");
    answers.get_my_profile = () => ({
      data: { ...PROFILE, last_name: "Lopez", updated_at: "later" },
      error: null,
    });
    await act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
    await waitFor(() => expect(screen.getByLabelText("Last name")).toHaveValue("Lopez"));

    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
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
    answers.get_my_profile = () => ({
      data: { ...PROFILE, avatar_url: "u1/new.webp", updated_at: SAVED_AT },
      error: null,
    });
    await act(async () => finishSave());
    expect(await screen.findByRole("button", { name: "Change photo" })).toBeInTheDocument();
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

  it("refuses a name of one letter and a space, without calling the server", async () => {
    await rename("A ");
    expect(await screen.findByText(/at least 2 characters/)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveFocus();
    expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
  });

  it("shows why the save failed and keeps what the person wrote", async () => {
    answers.update_my_profile = () => ({ data: null, error: { code: "22023", message: "raw" } });
    await rename("Ana");
    expect(await screen.findByText(/invalid input/i)).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
  });

  describe("with a stored photo", () => {
    const withPhoto = (avatar_url: string | null) => () => ({
      data: { ...PROFILE, avatar_url },
      error: null,
    });
    const REFUSED = () => ({ data: null, error: { code: "22023", message: "raw" } });

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => "blob:preview");
      URL.revokeObjectURL = vi.fn();
      mockUploadAvatar.mockResolvedValue("u1/new.webp");
      mockRemoveFiles.mockResolvedValue({ error: null });
      answers.get_my_profile = withPhoto("u1/old.webp");
    });

    async function savePhoto() {
      openForm();
      await screen.findByLabelText("First name");
      const photo = new File(["x"], "face.png", { type: "image/png" });
      fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [photo] } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    }

    it("removes the old one only once the profile points at the new one", async () => {
      let removedBeforeTheSave: number | undefined;
      answers.update_my_profile = () => {
        removedBeforeTheSave = mockRemoveFiles.mock.calls.length;
        answers.get_my_profile = withPhoto("u1/new.webp");
        return answers.get_my_profile();
      };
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
      expect(removedBeforeTheSave).toBe(0);
      expect(mockRemoveFiles).toHaveBeenCalledExactlyOnceWith(["u1/old.webp"]);
    });

    it("removes it once the profile has none", async () => {
      answers.update_my_profile = () => {
        answers.get_my_profile = withPhoto(null);
        return answers.get_my_profile();
      };
      openForm();
      fireEvent.click(await screen.findByRole("button", { name: /remove/i }));
      expect(mockRemoveFiles).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(mockRpc).toHaveBeenCalledWith(
        "update_my_profile",
        expect.objectContaining({ p_clear_avatar_url: true }),
      );
      expect(mockRemoveFiles).toHaveBeenCalledExactlyOnceWith(["u1/old.webp"]);
    });

    it("saves nothing when the photo could not be uploaded", async () => {
      mockUploadAvatar.mockRejectedValue(new Error("storage is down"));
      await savePhoto();
      expect(await screen.findByRole("button", { name: "Save changes" })).toBeEnabled();
      expect(mockUploadAvatar).toHaveBeenCalledOnce();
      expect(mockRpc).not.toHaveBeenCalledWith("update_my_profile", expect.anything());
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("keeps it and removes the new one when the profile is not saved", async () => {
      answers.update_my_profile = REFUSED;
      await savePhoto();
      expect(await screen.findByText(/invalid input/i)).toBeInTheDocument();
      expect(mockRemoveFiles).toHaveBeenCalledExactlyOnceWith(["u1/new.webp"]);
    });

    it.each([
      ["the save arrived and only its answer was lost", withPhoto("u1/new.webp")],
      ["nobody can tell whether the save arrived", () => ({ data: null, error: null })],
    ])("keeps the new one when %s", async (_when, profileNow) => {
      answers.update_my_profile = () => {
        answers.get_my_profile = profileNow;
        return REFUSED();
      };
      await savePhoto();
      expect(await screen.findByRole("button", { name: "Save changes" })).toBeEnabled();
      expect(mockRpc).toHaveBeenCalledWith("update_my_profile", expect.anything());
      expect(mockRemoveFiles).not.toHaveBeenCalled();
    });

    it("counts as saved even if the old one cannot be removed", async () => {
      mockRemoveFiles.mockRejectedValue(new Error("storage is down"));
      answers.update_my_profile = () => {
        answers.get_my_profile = withPhoto("u1/new.webp");
        return answers.get_my_profile();
      };
      await savePhoto();
      await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
      expect(mockRemoveFiles).toHaveBeenCalledOnce();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });
});
