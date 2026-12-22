import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ERROR_TEXT } from "@repo/db/errors";
import { AvatarUploader } from "@/components/admin/avatar-uploader";

describe("AvatarUploader", () => {
  it("rejects an SVG, which can carry scripts", () => {
    const onFileStaged = vi.fn();
    const { container } = render(
      <AvatarUploader
        currentAvatarUrl={null}
        firstName="Ada"
        lastName="Lovelace"
        onFileStaged={onFileStaged}
        onAvatarRemoved={vi.fn()}
      />,
    );

    const svg = new File(["<svg onload='alert(1)'/>"], "a.svg", { type: "image/svg+xml" });
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [svg] } });

    expect(onFileStaged).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.image_invalid);
  });
});
