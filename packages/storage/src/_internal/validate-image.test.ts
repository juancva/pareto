/**
 * Unit tests for validateImageMagicBytes.
 * P2 — storage utility coverage.
 */

import { describe, it, expect } from "vitest";
import { validateImageMagicBytes } from "./validate-image";

function withArrayBuffer(file: File, bytes: Uint8Array): File {
  const proxy = file as File & { slice: File["slice"] };
  const originalSlice = proxy.slice.bind(proxy);
  proxy.slice = ((start?: number, end?: number, contentType?: string) => {
    const blob = originalSlice(start, end, contentType);
    const slicedBytes = bytes.slice(start ?? 0, end ?? bytes.length);
    Object.defineProperty(blob, "arrayBuffer", {
      value: () =>
        Promise.resolve(
          slicedBytes.buffer.slice(
            slicedBytes.byteOffset,
            slicedBytes.byteOffset + slicedBytes.byteLength,
          ),
        ),
    });
    return blob;
  }) as File["slice"];
  return proxy;
}

function makeJpegFile(): File {
  const header = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], "photo.jpg", { type: "image/jpeg" }), header);
}

function makePngFile(): File {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], "photo.png", { type: "image/png" }), header);
}

function makeWebpFile(): File {
  const header = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // "RIFF"
    0x00, 0x00, 0x00, 0x00, // file size (irrelevant)
    0x57, 0x45, 0x42, 0x50, // "WEBP"
  ]);
  return withArrayBuffer(new File([header], "photo.webp", { type: "image/webp" }), header);
}

function makeGifFile(): File {
  const header = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], "photo.gif", { type: "image/gif" }), header);
}

function makeFakeFile(): File {
  const fakeBytes = new TextEncoder().encode("not an image content");
  return withArrayBuffer(
    new File([fakeBytes], "fake.jpg", { type: "image/jpeg" }),
    new Uint8Array(fakeBytes),
  );
}

describe("validateImageMagicBytes", () => {
  it("accepts a valid JPEG file", async () => {
    await expect(validateImageMagicBytes(makeJpegFile())).resolves.toBeUndefined();
  });

  it("accepts a valid PNG file", async () => {
    await expect(validateImageMagicBytes(makePngFile())).resolves.toBeUndefined();
  });

  it("accepts a valid WebP file", async () => {
    await expect(validateImageMagicBytes(makeWebpFile())).resolves.toBeUndefined();
  });

  it("accepts a valid GIF file", async () => {
    await expect(validateImageMagicBytes(makeGifFile())).resolves.toBeUndefined();
  });

  it("rejects a file with invalid magic bytes", async () => {
    await expect(validateImageMagicBytes(makeFakeFile())).rejects.toThrow(
      "File is not a valid image",
    );
  });

  it("rejects a RIFF file that is not WebP (bytes 8-11 differ)", async () => {
    const notWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // "RIFF"
      0x00, 0x00, 0x00, 0x00,
      0x41, 0x56, 0x49, 0x20, // "AVI " (not WEBP)
    ]);
    const f = withArrayBuffer(new File([notWebp], "video.avi", { type: "video/avi" }), notWebp);
    await expect(validateImageMagicBytes(f)).rejects.toThrow("File is not a valid image");
  });
});
