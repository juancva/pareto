const MAGIC_BYTES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "image/webp": [0x52, 0x49, 0x46, 0x46],
  "image/gif": [0x47, 0x49, 0x46],
};

export async function validateImageMagicBytes(file: File): Promise<void> {
  const buffer = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const matchesPrefix = (magic: number[]) => magic.every((b, i) => bytes[i] === b);

  const isValid =
    matchesPrefix(MAGIC_BYTES["image/jpeg"]) ||
    matchesPrefix(MAGIC_BYTES["image/png"]) ||
    matchesPrefix(MAGIC_BYTES["image/gif"]) ||
    (matchesPrefix(MAGIC_BYTES["image/webp"]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50);

  if (!isValid) {
    throw new Error("File is not a valid image. Accepted formats: JPEG, PNG, WebP, GIF.");
  }
}
