/**
 * Shared test helpers for @pareto/storage tests.
 *
 * Internal to the package (not exported from index.ts). Used by avatar.test.ts
 * and file.test.ts so magic-byte validation can run against real byte payloads
 * (the browser File/Blob mock in jsdom does not faithfully implement arrayBuffer()).
 */

/**
 * Attaches a custom arrayBuffer() to a File so magic-byte validation reads the
 * supplied bytes instead of the jsdom Blob implementation. Mutates and returns
 * the File for chaining inside test factory helpers (makeJpegFile, etc.).
 */
export function withArrayBuffer(file: File, bytes: Uint8Array): File {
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

export function makeJpegFile(name = "photo.jpg"): File {
  const header = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/jpeg" }), header);
}

export function makePngFile(name = "photo.png"): File {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return withArrayBuffer(new File([header], name, { type: "image/png" }), header);
}
