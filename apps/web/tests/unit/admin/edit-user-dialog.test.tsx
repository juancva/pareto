import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminUser } from "@repo/hooks";

const { rpc, changeEmail, uploadAvatar, toastSuccess } = vi.hoisted(() => ({
  rpc: vi.fn(),
  changeEmail: vi.fn(),
  uploadAvatar: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/admin/server-actions", () => ({
  changeUserEmailAction: changeEmail,
  sendPasswordResetEmailAction: vi.fn(),
}));
vi.mock("@repo/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/storage")>()),
  uploadAvatar,
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: toastSuccess, error: vi.fn(), info: vi.fn() },
}));
vi.mock("@/components/admin/avatar-uploader", () => ({
  AvatarUploader: ({ onFileStaged }: { onFileStaged: (file: File) => void }) => (
    <button type="button" onClick={() => onFileStaged(new File(["x"], "face.png"))}>
      Stage photo
    </button>
  ),
}));

import { EditUserDialog } from "@/components/admin/edit-user-dialog";

const CONFLICT_MESSAGE = "This record was changed by someone else. Reload and try again.";

const user: AdminUser = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "user@example.com",
  firstName: "Test",
  lastName: "User",
  avatarUrl: null,
  appRole: "standard",
  orgRole: "member",
  isActive: true,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "version-1",
  deactivatedAt: null,
  lastSignInAt: null,
  lastActiveAt: null,
};

const adminUser: AdminUser = { ...user, appRole: "admin" };

function renderDialog(target = user) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(<EditUserDialog user={target} onClose={onClose} />, { wrapper });
  return { onClose };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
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
  let version = 1;
  rpc.mockImplementation(async () => ({
    data: { id: user.id, updated_at: `version-${++version}` },
    error: null,
  }));
  changeEmail.mockResolvedValue({ data: { status: "ok" }, error: null });
  uploadAvatar.mockResolvedValue("path/to/avatar");
});

describe("EditUserDialog", () => {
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

  it("sends the version that was on screen when the dialog opened", async () => {
    const { onClose } = renderDialog();
    type("First name", "Grace");
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(callsTo("admin_update_user_profile")).toEqual([
      expect.objectContaining({ p_first_name: "Grace", p_expected_updated_at: "version-1" }),
    ]);
  });

  it("refuses to promote and change the email together, before any write", async () => {
    const { onClose } = renderDialog();
    type("Email", "new@example.com");
    chooseRole("Admin");
    save();

    expect(
      await screen.findByText("Save the new email first, then make this user an admin."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change email" })).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    expect(changeEmail).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe("after a demotion that was saved and an email that was refused", () => {
    async function demoteAndFailEmail() {
      changeEmail.mockResolvedValueOnce({ data: null, error: "email_exists" });
      renderDialog(adminUser);
      chooseRole("Standard");
      type("Email", "taken@example.com");
      save();
      fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
      await screen.findByText("This email is already in use.");
      rpc.mockClear();
      changeEmail.mockClear();
    }

    it("refuses to promote again with a new email, before any write", async () => {
      await demoteAndFailEmail();
      chooseRole("Admin");
      save();

      expect(
        await screen.findByText("Save the new email first, then make this user an admin."),
      ).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole("button", { name: "Stage photo" }));
    type("Email", "new@example.com");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

    expect(await screen.findByText(CONFLICT_MESSAGE)).toBeInTheDocument();
    expect(callsTo("update_user_app_role")).toEqual([]);
    expect(uploadAvatar).not.toHaveBeenCalled();
    expect(changeEmail).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("uploads the photo after the version check and then saves everything at once", async () => {
    const { onClose } = renderDialog();
    type("First name", "Grace");
    fireEvent.click(screen.getByRole("button", { name: "Stage photo" }));
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [check, write] = rpc.mock.invocationCallOrder;
    const [upload] = uploadAvatar.mock.invocationCallOrder;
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

  it("changes the role and the email only on the version that its own save produced", async () => {
    const { onClose } = renderDialog(adminUser);
    chooseRole("Standard");
    type("Email", "new@example.com");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(callsTo("update_user_app_role")).toEqual([
      expect.objectContaining({ p_expected_updated_at: "version-2" }),
    ]);
    expect(changeEmail).toHaveBeenCalledExactlyOnceWith({
      userId: user.id,
      newEmail: "new@example.com",
      expectedUpdatedAt: "version-3",
    });
  });

  it("saves no field when the photo cannot be uploaded", async () => {
    uploadAvatar.mockRejectedValue(new Error("network"));
    const { onClose } = renderDialog();
    type("First name", "Grace");
    fireEvent.click(screen.getByRole("button", { name: "Stage photo" }));
    save();

    expect(
      await screen.findByText("Could not upload avatar. Please try again."),
    ).toBeInTheDocument();
    expect(callsTo("admin_update_user_profile").map((args) => args.p_first_name)).toEqual([
      undefined,
    ]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("retries only what is missing, from the version that its own save produced", async () => {
    changeEmail.mockResolvedValueOnce({ data: null, error: "internal_error" });
    const { onClose } = renderDialog(adminUser);
    chooseRole("Standard");
    type("Email", "new@example.com");
    save();
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
    await waitFor(() => expect(changeEmail).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change email" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(callsTo("update_user_app_role")).toHaveLength(1);
    expect(callsTo("admin_update_user_profile").map((args) => args.p_expected_updated_at)).toEqual([
      "version-1",
      "version-3",
    ]);
  });
});
