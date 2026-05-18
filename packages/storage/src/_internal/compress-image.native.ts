/**
 * Mobile stub for image compression.
 *
 * Cross-platform sibling of compress-image.ts (web implementation). Metro
 * resolves this file automatically on React Native; web bundlers (Next.js
 * Turbopack, Webpack) pick the .ts variant.
 *
 * Why a stub: as of ADR-0090 there is no mobile caller that uploads images
 * (mobile UI does not expose avatar/file upload yet). When that ships,
 * replace the stub with an expo-image-manipulator implementation honoring
 * `maxWidthOrHeight` and `fileType`. Until then, the input File is returned
 * unchanged and `opts.maxSizeMB` is NOT enforced here; the storage Edge
 * Function (FILE_UPLOAD_MAX_SIZE_BYTES, 50 MB) is the last line of defense.
 *
 * Tracked as DEBT-013 in docs/product/app-snapshot.md.
 */

import type { CompressImageOptions } from "./compress-image";

export async function compressImage(file: File, _opts?: CompressImageOptions): Promise<File> {
  return file;
}
