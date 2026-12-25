import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ERROR_TEXT } from "@repo/db/errors";
import { AvatarUploader } from "@/components/admin/avatar-uploader";

const onFileStaged = vi.fn();
const onAvatarRemoved = vi.fn();

const uploader = (currentAvatarUrl: string | null) => (
  <AvatarUploader
    currentAvatarUrl={currentAvatarUrl}
    firstName="Ada"
    lastName="Lovelace"
    onFileStaged={onFileStaged}
    onAvatarRemoved={onAvatarRemoved}
  />
);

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
    expect(onFileStaged).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.image_invalid);
  });

  it("rejects a file over 5 MB and clears the message with the next valid one", () => {
    render(uploader(null));
    const heavy = png("heavy.png");
    Object.defineProperty(heavy, "size", { value: 5 * 1024 * 1024 + 1 });
    choose(heavy);
    expect(onFileStaged).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("5");

    choose(png("light.png"));
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(onFileStaged).toHaveBeenCalledOnce();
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
    expect(onAvatarRemoved).toHaveBeenCalledOnce();
    expect(removeButton()).toBeNull();
    expect(revoked()).toEqual(["blob:one.png", "blob:two.png"]);

    choose(png("three.png"));
    unmount();
    expect(revoked()).toEqual(["blob:one.png", "blob:two.png", "blob:three.png"]);
  });

  it("goes back to the saved photo when the saved photo changes", () => {
    const { rerender } = render(uploader("https://example.com/old.png"));
    fireEvent.click(removeButton()!);
    expect(removeButton()).toBeNull();

    rerender(uploader("https://example.com/new.png"));
    expect(removeButton()).toBeInTheDocument();

    choose(png("one.png"));
    rerender(uploader(null));
    expect(removeButton()).toBeNull();
    expect(revoked()).toEqual(["blob:one.png"]);
  });

  it("forgets an unsaved photo for good, even when the first saved photo comes back", () => {
    const { rerender } = render(uploader(null));
    choose(png("one.png"));
    expect(removeButton()).toBeInTheDocument();

    rerender(uploader("https://example.com/new.png"));
    rerender(uploader(null));
    expect(removeButton()).toBeNull();
    expect(revoked()).toEqual(["blob:one.png"]);
  });

  it("drops the error of a refused file when the saved photo changes", () => {
    const { rerender } = render(uploader(null));
    choose(new File(["x"], "a.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.image_invalid);

    rerender(uploader("https://example.com/new.png"));
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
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
