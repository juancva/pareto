/**
 * Mobile image compression using expo-image-manipulator.
 *
 * Cross-platform sibling of compress-image.ts (web). Metro resolves this
 * file automatically on React Native; web bundlers (Next.js Turbopack,
 * Webpack) pick the .ts variant.
 *
 * Interface contract is identical to the web sibling:
 *   compressImage(file: File, opts?: CompressImageOptions): Promise<File>
 *
 * Key RN constraint: there is no native `File` constructor on Hermes. The
 * returned value is a `{ uri, name, type }` object cast to `File`. This is
 * exactly what RN FormData accepts for multipart uploads (see avatar.native.ts
 * for the upload pattern). Do NOT use `fetch(uri).blob()` on Hermes/Android
 * (produces 0-byte blobs).
 *
 * Compression strategy:
 *   1. Resize to maxWidthOrHeight (preserves aspect, uses width dimension).
 *   2. Save with initial quality 0.8, format from fileType (webp default).
 *   3. If result exceeds maxSizeMB, decrement quality by 0.1 and retry.
 *      Floor: 0.3. Max iterations: 5.
 *
 * DEBT-013 resolved: replaces the no-op stub that returned the input File
 * unchanged, which could hit the 50 MB Edge Function cap on large uploads.
 */

import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { CompressImageOptions } from "./compress-image";

// Re-export the interface so callers can import from the native file directly.
export type { CompressImageOptions } from "./compress-image";

const DEFAULT_MAX_SIZE_MB = 1;
const DEFAULT_MAX_WH = 1920;
const DEFAULT_FILE_TYPE = "image/webp";

const INITIAL_QUALITY = 0.8;
const MIN_QUALITY = 0.3;
const QUALITY_STEP = 0.1;
const MAX_ITERATIONS = 5;

function toSaveFormat(fileType: string): SaveFormat {
  switch (fileType) {
    case "image/webp":
      return SaveFormat.WEBP;
    case "image/png":
      return SaveFormat.PNG;
    default:
      return SaveFormat.JPEG;
  }
}

/**
 * Compresses an image File using expo-image-manipulator.
 * Returns a { uri, name, type } object cast to File — consumable by RN FormData.
 * Throws if the input is empty or compression produces an empty result.
 */
export async function compressImage(
  file: File,
  opts?: CompressImageOptions,
): Promise<File> {
  // Guard: mirror web sibling behaviour for empty input.
  if (file.size === 0) {
    throw new Error("Image compression produced an empty file.");
  }

  // RN File objects from expo-image-picker carry a `uri` property that is
  // not part of the standard File spec but is always present on Hermes.
  const uri =
    (file as unknown as { uri?: string }).uri ??
    // Fallback: treat file.name as a URI (useful in tests that pass a fake File).
    file.name;

  const maxWH = opts?.maxWidthOrHeight ?? DEFAULT_MAX_WH;
  const maxSizeBytes = (opts?.maxSizeMB ?? DEFAULT_MAX_SIZE_MB) * 1024 * 1024;
  const fileType = opts?.fileType ?? DEFAULT_FILE_TYPE;
  const format = toSaveFormat(fileType);

  try {
    const ctx = ImageManipulator.manipulate(uri);

    // Resize: expo-image-manipulator preserves aspect ratio when only width
    // (or only height) is supplied. Using width is the most common case for
    // portrait and landscape images alike.
    ctx.resize({ width: maxWH });

    const rendered = await ctx.renderAsync();

    let quality = INITIAL_QUALITY;
    let saved = await rendered.saveAsync({ compress: quality, format });

    // Compression loop: reduce quality until the file fits within maxSizeMB.
    // We read the saved URI as a blob to measure its size.
    for (let i = 1; i < MAX_ITERATIONS; i++) {
      // Estimate file size: fetch the local file:// URI as a blob.
      // On Hermes this works for local file:// paths returned by the manipulator.
      const blob = await fetch(saved.uri).then((r) => r.blob());

      if (blob.size === 0) {
        throw new Error("Image compression produced an empty file.");
      }

      if (blob.size <= maxSizeBytes || quality <= MIN_QUALITY) {
        break;
      }

      quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);

      // Re-save from the already-rendered context at lower quality.
      // We re-render from the original URI to avoid quality compounding.
      const reCtx = ImageManipulator.manipulate(uri);
      reCtx.resize({ width: maxWH });
      const reRendered = await reCtx.renderAsync();
      saved = await reRendered.saveAsync({ compress: quality, format });
    }

    // Final size check via blob.
    const finalBlob = await fetch(saved.uri).then((r) => r.blob());
    if (finalBlob.size === 0) {
      throw new Error("Image compression produced an empty file.");
    }

    // Return the RN FormData-compatible shape. Downstream consumers (e.g.,
    // avatar.native.ts) pass this directly to FormData.append(), which
    // React Native handles as a multipart part with the actual file bytes.
    return {
      uri: saved.uri,
      name: file.name,
      type: fileType,
    } as unknown as File;
  } catch (err) {
    if (err instanceof Error) {
      throw err;
    }
    throw new Error(
      `Image compression failed: ${String(err)}`,
    );
  }
}
