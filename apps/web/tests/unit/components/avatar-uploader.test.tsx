import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ERROR_TEXT } from "@repo/db/errors";
import { AvatarUploader } from "@/components/avatar-uploader";
import { useStagedAvatar, type StagedAvatar } from "@/lib/hooks/use-staged-avatar";

let staged: StagedAvatar;

function Uploader({ savedUrl }: { savedUrl: string | null }) {
  const avatar = useStagedAvatar();
  useEffect(() => {
    staged = avatar.staged;
  });
  return (
    <AvatarUploader
      avatar={avatar}
      savedUrl={savedUrl}
      firstName="Ada"
      lastName="Lovelace"
      email="ada@example.test"
    />
  );
}
const uploader = (savedUrl: string | null) => <Uploader savedUrl={savedUrl} />;

const png = (name: string) => new File(["png"], name, { type: "image/png" });

function choose(file: File) {
  fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [file] } });
}

const removeButton = () => screen.queryByRole("button", { name: "Remove" });
const revoked = () => vi.mocked(URL.revokeObjectURL).mock.calls.flat();

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn((file) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
});

describe("AvatarUploader", () => {
  it("rejects an SVG, which can carry scripts", () => {
    render(uploader(null));
    choose(new File(["<svg onload='alert(1)'/>"], "a.svg", { type: "image/svg+xml" }));
    expect(staged.kind).toBe("unchanged");
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.image_invalid);
  });

  it("rejects a file over 5 MB and clears the message with the next valid one", () => {
    render(uploader(null));
    const heavy = png("heavy.png");
    Object.defineProperty(heavy, "size", { value: 5 * 1024 * 1024 + 1 });
    choose(heavy);
    expect(staged.kind).toBe("unchanged");
    expect(screen.getByRole("alert")).toHaveTextContent("5");

    choose(png("light.png"));
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(staged).toMatchObject({ kind: "new", previewUrl: "blob:light.png" });
  });

  it.each([
    ["a photo chosen before", () => choose(png("one.png"))],
    ["a removal", () => fireEvent.click(removeButton()!)],
  ])("a refused file cancels %s and shows the saved photo", (_what, stageBefore) => {
    render(uploader("https://example.com/old.png"));
    stageBefore();
    choose(new File(["x"], "a.svg", { type: "image/svg+xml" }));
    expect(staged.kind).toBe("unchanged");
    expect(removeButton()).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.image_invalid);
  });

  it("offers to remove a chosen file, and frees each preview it replaces", () => {
    const { unmount } = render(uploader(null));
    expect(screen.getByRole("button", { name: "Upload photo" })).toBeInTheDocument();
    expect(removeButton()).toBeNull();

    choose(png("one.png"));
    expect(screen.getByRole("button", { name: "Change photo" })).toBeInTheDocument();
    expect(revoked()).toEqual([]);

    choose(png("two.png"));
    expect(revoked()).toEqual(["blob:one.png"]);

    fireEvent.click(removeButton()!);
    expect(staged.kind).toBe("removed");
    expect(removeButton()).toBeNull();
    expect(revoked()).toEqual(["blob:one.png", "blob:two.png"]);

    choose(png("three.png"));
    unmount();
    expect(revoked()).toEqual(["blob:one.png", "blob:two.png", "blob:three.png"]);
  });

  it("keeps showing the chosen photo when the address of the saved one changes", () => {
    const { rerender } = render(uploader("https://example.com/old.png"));
    choose(png("one.png"));
    rerender(uploader("https://example.com/new.png"));
    expect(revoked()).toEqual([]);

    fireEvent.click(removeButton()!);
    rerender(uploader("https://example.com/newer.png"));
    expect(removeButton()).toBeNull();
  });

  it("keeps the keyboard focus when the saved photo changes", () => {
    const { rerender } = render(uploader("https://example.com/old.png"));
    const change = screen.getByRole("button", { name: "Change photo" });
    change.focus();
    choose(png("one.png"));

    rerender(uploader("https://example.com/new.png"));
    expect(change).toHaveFocus();
  });
});
