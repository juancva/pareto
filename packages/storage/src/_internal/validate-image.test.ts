import { expect, it } from "vitest";
import { withArrayBuffer } from "./test-helpers";
import { validateImageMagicBytes } from "./validate-image";

function fileWith(...parts: (string | number)[]): File {
  const bytes = new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...new TextEncoder().encode(part)] : part,
    ),
  );
  return withArrayBuffer(new File([bytes], "photo.jpg", { type: "image/jpeg" }), bytes);
}

const SIZE = [0, 0, 0, 0] as const;

it.each([
  ["JPEG", fileWith(0xff, 0xd8, 0xff, 0xe0, ...SIZE, ...SIZE)],
  ["PNG", fileWith(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, ...SIZE)],
  ["WebP", fileWith("RIFF", ...SIZE, "WEBP")],
  ["GIF", fileWith("GIF89a", ...SIZE, 0, 0)],
])("accepts a %s", async (_type, file) => {
  await expect(validateImageMagicBytes(file)).resolves.toBeUndefined();
});

it.each([
  ["a text", fileWith("not an image content")],
  ["a RIFF video", fileWith("RIFF", ...SIZE, "AVI ")],
])("refuses %s that says it is an image", async (_what, file) => {
  await expect(validateImageMagicBytes(file)).rejects.toThrow("File is not a valid image");
});
