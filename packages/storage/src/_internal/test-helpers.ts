export function makePhoto(content: (string | number)[], name = "photo.jpg"): File {
  const bytes = content.flatMap((part) =>
    typeof part === "string" ? [...new TextEncoder().encode(part)] : part,
  );
  return new File([new Uint8Array(bytes)], name, { type: "image/jpeg" });
}

export function makeJpegFile(name?: string): File {
  return makePhoto([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0], name);
}
