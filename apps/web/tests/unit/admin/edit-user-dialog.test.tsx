import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminUser } from "@repo/hooks";

const { rpc, changeEmail, uploadAvatar, removeUnusedAvatars, removeUnsavedAvatar, toastSuccess } =
  vi.hoisted(() => ({
    rpc: vi.fn(),
    changeEmail: vi.fn(),
    uploadAvatar: vi.fn(),
    removeUnusedAvatars: vi.fn(),
    removeUnsavedAvatar: vi.fn(),
    toastSuccess: vi.fn(),
  }));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc,
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }),
      }),
    },
  }),
}));
vi.mock("@/lib/admin/server-actions", () => ({
  changeUserEmailAction: changeEmail,
  sendPasswordResetEmailAction: vi.fn(),
}));
vi.mock("@repo/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/storage")>()),
  uploadAvatar,
  removeUnusedAvatars,
  removeUnsavedAvatar,
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: toastSuccess, error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
import { AppError, ERROR_TEXT } from "@repo/db/errors";
import { toast } from "@/components/ui/sonner";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";
import { RAW_ADMIN_USER, rawUsersPage } from "../../utils/raw-admin-user";

const user: AdminUser = {
  id: "00000000-0000-0000-0000-000000000001",
  publicId: "user_7YWHMfk9JZe1LMQ5",
  email: "user@example.test",
  firstName: "Test",
  lastName: "User",
  avatarUrl: null,
  appRole: "standard",
  isActive: true,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "version-1",
  lastSignInAt: null,
  lastActiveAt: null,
};

const adminUser: AdminUser = { ...user, appRole: "admin" };

function renderDialog(target = user, currentUserId = "another-admin") {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const dialog = (shown: AdminUser) => (
    <EditUserDialog user={shown} currentUserId={currentUserId} onClose={onClose} />
  );
  const { rerender } = render(dialog(target), { wrapper });
  return { onClose, receive: (changed: AdminUser) => rerender(dialog(changed)) };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const stagePhoto = (name = "face.png") =>
  fireEvent.change(document.querySelector("input[type=file]")!, {
    target: { files: [new File(["x"], name, { type: "image/png" })] },
  });
const pressRemove = () => fireEvent.click(screen.getByRole("button", { name: "Remove" }));
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

function chooseRole(name: "Admin" | "Standard") {
  fireEvent.keyDown(screen.getByLabelText("Role"), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" });
}

const callsTo = (name: string) =>
  rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args);

const conflict = { data: null, error: { code: "40001", message: "concurrent_modification" } };

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn((file) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
  let version = 1;
  rpc.mockImplementation(async () => ({
    data: { id: user.id, updated_at: `version-${++version}` },
    error: null,
  }));
  changeEmail.mockResolvedValue({ data: { oldAccessRemoved: true }, error: null });
  uploadAvatar.mockResolvedValue("path/to/avatar");
  removeUnusedAvatars.mockResolvedValue(undefined);
  removeUnsavedAvatar.mockResolvedValue(undefined);
});

describe("EditUserDialog", () => {
  it("keeps the typed text and the version it opened with when the user changes elsewhere", async () => {
    const { receive } = renderDialog();
    type("First name", "Grace");

    receive({ ...user, firstName: "Other", lastName: "Admin", updatedAt: "version-9" });

    expect(screen.getByLabelText("First name")).toHaveValue("Grace");
    expect(screen.getByLabelText("Last name")).toHaveValue("User");
    save();
    await waitFor(() => expect(callsTo("admin_update_user_profile")).toHaveLength(1));
    expect(callsTo("admin_update_user_profile")[0]).toMatchObject({
      p_first_name: "Grace",
      p_expected_updated_at: "version-1",
    });
  });

  it("locks the email and the role on the admin's own account, and says why", () => {
    renderDialog(adminUser, adminUser.id);
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.getByText("Change your email from your account page.")).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toBeDisabled();
    expect(screen.getByText("You cannot change your own role.")).toBeInTheDocument();
  });

  it("locks the email of another admin until the role goes to Standard", () => {
    renderDialog(adminUser);
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.getByText("Only the email of a standard user can change.")).toBeInTheDocument();
    chooseRole("Standard");
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("readonly");
  });

  it("cannot be edited while it saves, so nothing typed is lost when it closes", async () => {
    let finishUpload!: (path: string) => void;
    uploadAvatar.mockReturnValue(new Promise((resolve) => (finishUpload = resolve)));
    const { onClose } = renderDialog();
    stagePhoto();
    save();
    await waitFor(() => expect(uploadAvatar).toHaveBeenCalled());

    for (const label of ["First name", "Last name", "Email", "Role"]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
    }
    expect(screen.getByRole("button", { name: "Change photo" })).toBeDisabled();
    await act(async () => finishUpload("path/to/avatar"));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it.each([
    ["a new photo", () => stagePhoto(), true, "path/to/avatar"],
    ["a removed photo", () => pressRemove(), false, undefined],
  ])("keeps showing %s after the email question is cancelled", async (_w, stage, shows, saved) => {
    const { onClose } = renderDialog({ ...user, avatarUrl: "https://cdn/old.webp" });
    stage();
    type("Email", "new@example.test");
    save();
    const question = await screen.findByRole("alertdialog");
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    await screen.findByLabelText("Email");

    expect(screen.queryByRole("button", { name: "Remove" }) !== null).toBe(shows);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    type("Email", user.email);
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(callsTo("admin_update_user_profile").at(-1)).toMatchObject({
      p_avatar_url: saved,
      p_clear_avatar: !shows,
    });
  });

  it("renders the form with noValidate so custom validation is the only surface", () => {
    renderDialog();
    expect(screen.getByRole("dialog").querySelector("form")).toHaveAttribute("novalidate");
  });

  it("shows the first error when the admin leaves the field, then updates it while typing", async () => {
    renderDialog();
    type("First name", "G");
    expect(screen.queryByText("First name must be at least 2 characters")).toBeNull();
    fireEvent.blur(screen.getByLabelText("First name"));
    expect(await screen.findByText("First name must be at least 2 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toBeInvalid();

    type("First name", "Grace");
    await waitFor(() =>
      expect(screen.queryByText("First name must be at least 2 characters")).toBeNull(),
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  describe("a person without a saved name", () => {
    const nameless: AdminUser = { ...user, firstName: null, lastName: null };

    it("can get another role and email, and no name is written", async () => {
      const { onClose } = renderDialog({ ...nameless, appRole: "admin" });
      chooseRole("Standard");
      type("Email", "new@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(callsTo("update_user_app_role")).toHaveLength(1);
      expect(changeEmail).toHaveBeenCalledOnce();
      expect(callsTo("admin_update_user_profile")).toEqual([]);
    });

    it("can get only a first name, and the last name is not written", async () => {
      const { onClose } = renderDialog(nameless);
      type("First name", "Grace");
      save();

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(callsTo("admin_update_user_profile")).toEqual([
        expect.objectContaining({ p_first_name: "Grace", p_last_name: undefined }),
      ]);
    });

    it("cannot lose a name that was saved while the dialog was open", async () => {
      changeEmail.mockResolvedValueOnce({ data: null, error: { code: "email_exists" } });
      renderDialog(nameless);
      type("First name", "Grace");
      type("Email", "taken@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      await screen.findByText(/Saved: name and photo/);
      rpc.mockClear();

      type("First name", "");
      save();
      expect(
        await screen.findByText("First name must be at least 2 characters"),
      ).toBeInTheDocument();
      expect(rpc).not.toHaveBeenCalled();
    });
  });

  it("writes no name when only the photo changed", async () => {
    const { onClose } = renderDialog();
    stagePhoto();
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(callsTo("admin_update_user_profile").at(-1)).toMatchObject({
      p_first_name: undefined,
      p_last_name: undefined,
      p_avatar_url: "path/to/avatar",
    });
  });

  it("refuses to blank a saved name", async () => {
    renderDialog();
    type("Last name", "");
    save();
    expect(await screen.findByText("Last name must be at least 2 characters")).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends the version that was on screen when the dialog opened", async () => {
    const { onClose } = renderDialog();
    type("First name", "Grace");
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(callsTo("admin_update_user_profile")).toEqual([
      expect.objectContaining({ p_first_name: "Grace", p_expected_updated_at: "version-1" }),
    ]);
  });

  it.each([
    { oldAccessRemoved: true, warnings: [] },
    {
      oldAccessRemoved: false,
      warnings: [
        [expect.stringMatching(/new@example\.test.*Deactivate this user/), { duration: Infinity }],
      ],
    },
  ])(
    "warns the admin only when the old access still works (removed: $oldAccessRemoved)",
    async ({ oldAccessRemoved, warnings }) => {
      vi.mocked(toast.warning).mockClear();
      changeEmail.mockResolvedValueOnce({ data: { oldAccessRemoved }, error: null });
      const { onClose } = renderDialog();
      type("Email", "new@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(vi.mocked(toast.warning).mock.calls).toEqual(warnings);
    },
  );

  it("refuses to promote and change the email together, before any write", async () => {
    const { onClose } = renderDialog();
    type("Email", "new@example.test");
    chooseRole("Admin");
    await waitFor(() => expect(screen.getByLabelText("Role")).toHaveFocus());
    save();

    expect(await screen.findByText(/^The email of an admin cannot change/)).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Change email" })).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    expect(changeEmail).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("after a demotion that was saved and an email that was refused", () => {
    async function demoteAndFailEmail() {
      changeEmail.mockResolvedValueOnce({ data: null, error: { code: "email_exists" } });
      renderDialog(adminUser);
      chooseRole("Standard");
      type("Email", "taken@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      await screen.findByText(ERROR_TEXT.email_exists);
      await waitFor(() => expect(screen.getByLabelText("Email")).toHaveFocus());
      rpc.mockClear();
      changeEmail.mockClear();
    }

    it("refuses to promote again with a new email, before any write", async () => {
      await demoteAndFailEmail();
      chooseRole("Admin");
      save();

      expect(await screen.findByText(/^The email of an admin cannot change/)).toBeInTheDocument();
      expect(rpc).not.toHaveBeenCalled();
      expect(changeEmail).not.toHaveBeenCalled();
    });

    it("promotes again when the email goes back to the saved one", async () => {
      await demoteAndFailEmail();
      chooseRole("Admin");
      type("Email", "not-an-email");
      await waitFor(() => expect(screen.getByLabelText("Email")).toBeInvalid());
      type("Email", adminUser.email);
      await waitFor(() => expect(screen.getByLabelText("Email")).toBeValid());
      save();

      await waitFor(() =>
        expect(callsTo("update_user_app_role")).toEqual([
          expect.objectContaining({ p_new_role: "admin" }),
        ]),
      );
    });
  });

  it("writes nothing else when another admin saved first", async () => {
    rpc.mockResolvedValue(conflict);
    const { onClose } = renderDialog(adminUser);
    chooseRole("Standard");
    stagePhoto();
    type("Email", "new@example.test");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

    expect(
      await screen.findByText(`Nothing was saved. ${ERROR_TEXT.conflict}`),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load latest" })).toBeNull();
    expect(callsTo("update_user_app_role")).toEqual([]);
    expect(uploadAvatar).not.toHaveBeenCalled();
    expect(changeEmail).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("when another admin saved first and their version can be read", () => {
    const theirs = {
      ...RAW_ADMIN_USER,
      id: user.id,
      first_name: "Theirs",
      last_name: "User",
      updated_at: "version-5",
    };

    async function saveAndConflict() {
      rpc.mockImplementation(async (name: string) =>
        name === "get_admin_users" ? rawUsersPage([theirs]) : conflict,
      );
      const { onClose } = renderDialog();
      type("First name", "Mine");
      stagePhoto();
      save();
      expect(await screen.findByRole("alertdialog")).toHaveTextContent(
        "Another admin changed this user",
      );
      return onClose;
    }

    it("loads it, and the next save works", async () => {
      const onClose = await saveAndConflict();
      fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
      expect(await screen.findByLabelText("First name")).toHaveValue("Theirs");
      expect(screen.queryByText(/Nothing was saved/)).toBeNull();

      rpc.mockClear();
      rpc.mockResolvedValue({ data: { id: user.id, updated_at: "version-6" }, error: null });
      type("First name", "Grace");
      save();
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(callsTo("admin_update_user_profile")).toEqual([
        expect.objectContaining({ p_first_name: "Grace", p_expected_updated_at: "version-5" }),
      ]);
      expect(uploadAvatar).not.toHaveBeenCalled();
    });

    it("keeps what was typed when the admin keeps editing", async () => {
      const onClose = await saveAndConflict();
      fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
      expect(await screen.findByLabelText("First name")).toHaveValue("Mine");
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it("uploads the photo after the version check and then saves everything at once", async () => {
    const { onClose } = renderDialog();
    type("First name", "Grace");
    stagePhoto();
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [check = 0, write = 0] = rpc.mock.invocationCallOrder;
    const [upload = 0] = uploadAvatar.mock.invocationCallOrder;
    expect([check, upload, write]).toEqual([check, upload, write].toSorted((a, b) => a - b));
    expect(callsTo("admin_update_user_profile")).toEqual([
      expect.objectContaining({ p_expected_updated_at: "version-1", p_first_name: undefined }),
      expect.objectContaining({
        p_expected_updated_at: "version-2",
        p_first_name: "Grace",
        p_avatar_url: "path/to/avatar",
      }),
    ]);
  });

  it("removes the old photo only once the profile points at the new one", async () => {
    const { onClose } = renderDialog();
    stagePhoto();
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(removeUnusedAvatars).toHaveBeenCalledExactlyOnceWith({
      userId: user.id,
      savedPath: "path/to/avatar",
      replacedUrl: null,
      readSavedUrl: expect.any(Function),
    });
    const [{ readSavedUrl }] = removeUnusedAvatars.mock.calls[0] ?? [];
    rpc.mockResolvedValue(
      rawUsersPage([{ ...RAW_ADMIN_USER, id: user.id, avatar_url: "path/to/avatar" }]),
    );
    expect(await readSavedUrl()).toMatch(/\/path\/to\/avatar\?v=/);
    expect(rpc).toHaveBeenLastCalledWith(
      "get_admin_users",
      expect.objectContaining({ p_search: user.publicId }),
    );
    rpc.mockResolvedValue(rawUsersPage([]));
    await expect(readSavedUrl()).rejects.toMatchObject({ code: "not_found" });
  });

  it("removes the stored photo once the profile has none", async () => {
    const avatarUrl = "https://cdn.example.com/avatars/old.webp";
    const { onClose } = renderDialog({ ...user, avatarUrl });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(removeUnusedAvatars).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ userId: user.id, savedPath: null, replacedUrl: avatarUrl }),
    );
  });

  it("keeps the current photo and removes the new one when another admin saves during the upload", async () => {
    renderDialog();
    stagePhoto();
    uploadAvatar.mockImplementation(async () => {
      rpc.mockResolvedValue(conflict);
      return "path/to/avatar";
    });
    save();

    expect(await screen.findByText(/Not saved: name and photo/)).toBeInTheDocument();
    expect(removeUnusedAvatars).not.toHaveBeenCalled();
    expect(removeUnsavedAvatar).toHaveBeenCalledExactlyOnceWith(
      "path/to/avatar",
      expect.any(Function),
    );
  });

  it("changes the role and the email only on the version that its own save produced", async () => {
    const { onClose } = renderDialog(adminUser);
    chooseRole("Standard");
    type("Email", "new@example.test");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(callsTo("update_user_app_role")).toEqual([
      expect.objectContaining({ p_expected_updated_at: "version-1" }),
    ]);
    expect(changeEmail).toHaveBeenCalledExactlyOnceWith({
      userId: user.id,
      newEmail: "new@example.test",
      expectedUpdatedAt: "version-2",
    });
  });

  it("saves no field when the photo cannot be uploaded", async () => {
    uploadAvatar.mockRejectedValue(new Error("network"));
    const { onClose } = renderDialog();
    type("First name", "Grace");
    stagePhoto();
    save();

    expect(
      await screen.findByText(new RegExp(`Nothing was saved. ${ERROR_TEXT.unexpected}`)),
    ).toBeInTheDocument();
    expect(callsTo("admin_update_user_profile").map((args) => args.p_first_name)).toEqual([
      undefined,
    ]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("retries only what is missing, from the version that its own save produced", async () => {
    changeEmail.mockResolvedValueOnce({ data: null, error: { code: "unavailable" } });
    const { onClose } = renderDialog(adminUser);
    chooseRole("Standard");
    type("Email", "new@example.test");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
    await waitFor(() => expect(changeEmail).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsTo("update_user_app_role")).toHaveLength(1);
    expect(changeEmail.mock.calls.map(([sent]) => sent.expectedUpdatedAt)).toEqual([
      "version-2",
      "version-2",
    ]);
    expect(callsTo("admin_update_user_profile")).toEqual([]);
  });

  describe("when only some parts were saved", () => {
    async function saveNameAndRefuseEmail() {
      changeEmail.mockResolvedValueOnce({ data: null, error: { code: "email_exists" } });
      const { onClose } = renderDialog();
      type("First name", "Grace ");
      type("Email", "taken@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      const summary = await screen.findByText(/Saved: name and photo/);
      return { onClose, summary };
    }

    it("says what was saved and what was not, and marks the field that can be fixed", async () => {
      const { onClose, summary } = await saveNameAndRefuseEmail();
      expect(summary).toHaveTextContent("Not saved: email");
      expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByText(ERROR_TEXT.email_exists)).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it("sends only the part that failed when the admin tries again", async () => {
      const { onClose } = await saveNameAndRefuseEmail();
      type("Email", "grace@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(callsTo("admin_update_user_profile")).toHaveLength(1);
      expect(changeEmail).toHaveBeenLastCalledWith({
        userId: user.id,
        newEmail: "grace@example.test",
        expectedUpdatedAt: "version-2",
      });
    });

    it("does not upload the photo again after it was saved", async () => {
      changeEmail.mockResolvedValueOnce({ data: null, error: { code: "email_exists" } });
      const { onClose } = renderDialog();
      stagePhoto();
      type("Email", "taken@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      await screen.findByText(/Saved: name and photo/);

      type("Email", "grace@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(uploadAvatar).toHaveBeenCalledOnce();
    });

    it("stops at the part that failed and names the ones it did not try", async () => {
      rpc.mockResolvedValue({ data: null, error: { code: "PGRST002", message: "raw" } });
      renderDialog(adminUser);
      chooseRole("Standard");
      type("Email", "new@example.test");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

      expect(
        await screen.findByText(`Not saved: role, email. ${ERROR_TEXT.unavailable}`),
      ).toBeInTheDocument();
      expect(changeEmail).not.toHaveBeenCalled();
    });
  });

  it("closes when everything was saved, without touching the email", async () => {
    const { onClose } = renderDialog();
    type("First name", "Grace");
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(changeEmail).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledOnce();
  });

  it("says that there is nothing to save when nothing changed", async () => {
    const { onClose } = renderDialog();
    save();
    expect(toast.info).toHaveBeenCalledExactlyOnceWith("No changes to save.");
    expect(rpc).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("takes other capital letters in the email for no change", async () => {
    renderDialog();
    type("Email", "User@Example.test");
    save();
    await waitFor(() => expect(toast.info).toHaveBeenCalledExactlyOnceWith("No changes to save."));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(changeEmail).not.toHaveBeenCalled();
  });

  it("promotes a user whose email only got other capital letters", async () => {
    const { onClose } = renderDialog();
    type("Email", "User@Example.test");
    chooseRole("Admin");
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(callsTo("update_user_app_role")).toHaveLength(1);
    expect(changeEmail).not.toHaveBeenCalled();
  });

  it("keeps the email of an admin locked when it only has other capital letters", () => {
    renderDialog(adminUser);
    chooseRole("Standard");
    type("Email", "User@Example.test");
    chooseRole("Admin");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
  });

  it("gives the reason of a part that has no field of its own", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST002", message: "raw" } });
    renderDialog();
    type("First name", "Grace");
    save();
    expect(await screen.findByText(/Not saved: name and photo/)).toHaveTextContent(
      ERROR_TEXT.unavailable,
    );
    expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument();
  });

  it("says why the photo did not upload", async () => {
    uploadAvatar.mockRejectedValue(new AppError("image_invalid"));
    renderDialog();
    stagePhoto();
    save();
    expect(await screen.findByText(/Nothing was saved/)).toHaveTextContent("not a valid image");
  });

  it("says before an email change that the password and the linked accounts stop working", async () => {
    renderDialog();
    type("Email", "new@example.test");
    save();
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "removes their password and linked social sign-in",
    );
    expect(changeEmail).not.toHaveBeenCalled();
  });

  it("keeps the email question open until the save answers", async () => {
    let finish!: (answer: unknown) => void;
    changeEmail.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { onClose } = renderDialog();
    type("Email", "new@example.test");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

    await waitFor(() => expect(changeEmail).toHaveBeenCalled());
    expect(screen.getByText("Change email address?")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish({ data: { ok: true }, error: null }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
