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
 * for upload payloads (produces 0-byte blobs). For SIZE MEASUREMENT we use
 * `expo-file-system`'s `getInfoAsync`, which is reliable on both platforms.
 *
 * Compression strategy:
 *   1. Render once at maxWidthOrHeight (preserves aspect, uses width dimension).
 *   2. Save with INITIAL_QUALITY (0.8) -> measure size.
 *   3. If result exceeds maxSizeMB, save the SAME rendered context at lower
 *      quality (no re-render: quality is applied at encode time, pixel buffer
 *      is shared). Decrement by QUALITY_STEP, floor at MIN_QUALITY.
 *   4. Delete intermediate temp files before returning the final one.
 *
 * DEBT-013 resolved (2026-05-19): replaces the no-op stub that returned the
 * input File unchanged.
 */

import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as FileSystem from "expo-file-system";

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
    case "image/jpeg":
    case "image/jpg":
      return SaveFormat.JPEG;
    default:
      throw new Error(`Unsupported fileType for compression: ${fileType}`);
  }
}

async function safeDelete(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Intermediate cleanup is best-effort. iOS auto-cleans NSTemporaryDirectory();
    // Android stores in app cache and is reclaimed by the OS under storage pressure.
  }
}

async function getFileSizeBytes(uri: string): Promise<number> {
  // Legacy API on expo-file-system 55: getInfoAsync returns { exists, size, ... }
  // when the file exists. The new File class API is preferred long-term but
  // is not stable across SDK 55 minor versions; legacy stays correct here.
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) {
    throw new Error("Image compression produced an empty file.");
  }
  return (info as unknown as { size?: number }).size ?? 0;
}

/**
 * Compresses an image File using expo-image-manipulator.
 * Returns a { uri, name, type } object cast to File — consumable by RN FormData.
 * Throws if the input is empty, the format is unsupported, or compression fails.
 */
export async function compressImage(
  file: File,
  opts?: CompressImageOptions,
): Promise<File> {
  // RN File objects from expo-image-picker carry a `uri` property that is
  // not part of the standard File spec but is always present on Hermes.
  // Tests can pass a fake File with explicit { uri, name, type }.
  const uri = (file as unknown as { uri?: string }).uri;
  if (!uri) {
    throw new Error("compressImage (native): file.uri is required.");
  }

  // Guard: mirror web sibling behaviour for empty input.
  if (file.size === 0) {
    throw new Error("Image compression produced an empty file.");
  }

  const maxWH = opts?.maxWidthOrHeight ?? DEFAULT_MAX_WH;
  const maxSizeBytes = (opts?.maxSizeMB ?? DEFAULT_MAX_SIZE_MB) * 1024 * 1024;
  const fileType = opts?.fileType ?? DEFAULT_FILE_TYPE;
  const format = toSaveFormat(fileType);

  // Track intermediate URIs for cleanup. Each saveAsync produces a new temp file;
  // only the final one is returned to the caller.
  const intermediateUris: string[] = [];

  try {
    // Render once: resize + decode happens here. saveAsync below only re-encodes,
    // which is cheap. This avoids the 5x decode cost of the previous design.
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: maxWH });
    const rendered = await ctx.renderAsync();

    let quality = INITIAL_QUALITY;
    let saved = await rendered.saveAsync({ compress: quality, format });
    let savedSize = await getFileSizeBytes(saved.uri);

    for (let i = 1; i < MAX_ITERATIONS; i++) {
      if (savedSize <= maxSizeBytes || quality <= MIN_QUALITY) break;
      // Drop the previous intermediate before producing the next one.
      intermediateUris.push(saved.uri);
      quality = Math.max(MIN_QUALITY, quality - QUALITY_STEP);
      saved = await rendered.saveAsync({ compress: quality, format });
      savedSize = await getFileSizeBytes(saved.uri);
    }

    // Cleanup all intermediate files (the final saved.uri is intentionally kept).
    await Promise.all(intermediateUris.map(safeDelete));

    return {
      uri: saved.uri,
      name: file.name,
      type: fileType,
    } as unknown as File;
  } catch (err) {
    // On failure, clean every URI we know about (intermediate + any not yet returned).
    await Promise.all(intermediateUris.map(safeDelete));
    if (err instanceof Error) throw err;
    throw new Error(`Image compression failed: ${String(err)}`);
  }
}
