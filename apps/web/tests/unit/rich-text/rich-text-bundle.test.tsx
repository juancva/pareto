import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const shipped = vi.hoisted(() => new Set<string>());

vi.mock("@tiptap/extension-image", async (importOriginal) => {
  shipped.add("image");
  return importOriginal();
});
vi.mock("@tiptap/extension-color", async (importOriginal) => {
  shipped.add("color");
  return importOriginal();
});
vi.mock("@tiptap/extension-code-block-lowlight", async (importOriginal) => {
  shipped.add("code block");
  return importOriginal();
});
vi.mock("@tiptap/markdown", async (importOriginal) => {
  shipped.add("markdown");
  return importOriginal();
});

import { RichTextEditor } from "@/components/rich-text-editor";
import { TooltipProvider } from "@/components/ui/tooltip";

it("does not load the vendored extensions for formats that the editor does not offer", async () => {
  render(
    <TooltipProvider>
      <RichTextEditor content="<p>Text</p>" />
    </TooltipProvider>,
  );
  await screen.findByRole("textbox", {}, { timeout: 10_000 });
  expect([...shipped]).toEqual([]);
});
