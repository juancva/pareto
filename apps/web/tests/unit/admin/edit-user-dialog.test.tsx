/**
 * Unit test for EditUserDialog a11y contract (audit-cert FE-C1).
 * The admin edit form must carry `noValidate` so the custom aria-invalid +
 * role="alert" pattern is the single validation surface (native browser
 * validation would otherwise block submit without announcing the live region).
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 */

import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/admin/avatar-uploader", () => ({
  AvatarUploader: () => <div data-testid="avatar-uploader" />,
}));
vi.mock("@/lib/hooks/use-admin-update-user", () => ({
  useAdminUpdateProfile: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAdminUpdateEmail: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/hooks/use-admin-users", () => ({
  useUpdateUserRole: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@repo/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/storage")>()),
  uploadAvatar: vi.fn(),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { EditUserDialog } from "@/components/admin/edit-user-dialog";

const user = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "user@example.com",
  firstName: "Test",
  lastName: "User",
  avatarUrl: null,
  appRole: "user" as const,
  createdAt: new Date().toISOString(),
};

describe("EditUserDialog a11y (FE-C1)", () => {
  it("renders the form with noValidate so custom validation is the only surface", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { baseElement } = render(<EditUserDialog user={user as any} onClose={vi.fn()} />);

    const form = baseElement.querySelector("form");
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("novalidate");
  });
});
