import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppError } from "@repo/db/errors";
import type { AdminUser } from "@repo/hooks";

const { updateProfile, updateEmail, updateRole, mockUploadAvatar } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  updateEmail: vi.fn(),
  updateRole: vi.fn(),
  mockUploadAvatar: vi.fn(),
}));

vi.mock("@/components/ui/sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@/components/admin/avatar-uploader", () => ({
  AvatarUploader: ({ onFileStaged }: { onFileStaged: (file: File) => void }) => (
    <button type="button" onClick={() => onFileStaged(new File(["x"], "me.png"))}>
      Stage photo
    </button>
  ),
}));
vi.mock("@/lib/hooks/use-admin-update-user", () => ({
  useAdminUpdateProfile: () => ({ mutateAsync: updateProfile, isPending: false }),
  useAdminUpdateEmail: () => ({ mutateAsync: updateEmail, isPending: false }),
}));
vi.mock("@/lib/hooks/use-admin-users", () => ({
  useUpdateUserRole: () => ({ mutateAsync: updateRole, isPending: false }),
}));
vi.mock("@repo/storage", () => ({ uploadAvatar: mockUploadAvatar }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { toast } from "@/components/ui/sonner";
import { EditUserDialog } from "@/components/admin/edit-user-dialog";

const USER = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "maria@example.com",
  firstName: "Maria",
  lastName: "Garcia",
  avatarUrl: null,
  appRole: "standard",
} as AdminUser;

const onClose = vi.fn();
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  for (const save of [updateProfile, updateEmail, updateRole]) save.mockResolvedValue({});
  render(<EditUserDialog user={USER} onClose={onClose} />);
});

function editNameAndEmail() {
  type("First name", "Ana");
  type("Email", "ana@example.com");
  press("Save changes");
}

describe("EditUserDialog", () => {
  it("leaves validation to the form, not to the browser", () => {
    expect(document.querySelector("form")).toHaveAttribute("novalidate");
  });

  it("closes when everything was saved", async () => {
    type("First name", "Ana");
    press("Save changes");
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(updateEmail).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("says what was saved and what was not, and marks the field that can be fixed", async () => {
    updateEmail.mockRejectedValue(new AppError("email_exists"));
    editNameAndEmail();
    press("Change email");

    const summary = await screen.findByText(/Saved: name and photo/);
    expect(summary).toHaveTextContent("Not saved: email");
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("An account with this email already exists.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sends only the part that failed when the admin tries again", async () => {
    updateEmail.mockRejectedValueOnce(new AppError("email_exists"));
    editNameAndEmail();
    press("Change email");
    await screen.findByText(/Saved: name and photo/);

    type("Email", "ana.garcia@example.com");
    press("Save changes");
    press("Change email");

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(updateProfile).toHaveBeenCalledOnce();
    expect(updateEmail).toHaveBeenLastCalledWith({
      userId: USER.id,
      newEmail: "ana.garcia@example.com",
    });
  });

  it("gives the reason of a part that has no field of its own", async () => {
    updateProfile.mockRejectedValue(new AppError("unavailable"));
    type("First name", "Ana");
    press("Save changes");
    expect(await screen.findByText(/Not saved: name and photo/)).toHaveTextContent(
      "This service is unavailable.",
    );
    expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument();
  });

  it("saves nothing when the photo does not upload, and says so", async () => {
    mockUploadAvatar.mockRejectedValue(new AppError("image_invalid"));
    press("Stage photo");
    type("First name", "Ana");
    press("Save changes");

    expect(await screen.findByText(/Nothing was saved/)).toHaveTextContent("not a valid image");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("keeps the email question open until the save answers", async () => {
    let finish!: () => void;
    updateEmail.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    type("Email", "ana@example.com");
    press("Save changes");
    press("Change email");

    expect(await screen.findByText("Change email address?")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
