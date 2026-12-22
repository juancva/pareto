import { MIME_EXTENSIONS } from "./storage-constants.ts";

const MAX_BYTES_IN_A_FILE_SYSTEM = 255;
const INVISIBLE_CONTROLS = /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu;
const PATH_SEPARATORS = /[/\\]/g;
const KNOWN_EXTENSION = new RegExp(
  `\\.(${[...Object.values(MIME_EXTENSIONS), "jpeg"].join("|")})$`,
  "i",
);

const byteLength = (text: string) => new TextEncoder().encode(text).byteLength;

function cutToBytes(text: string, maxBytes: number): string {
  let kept = "";
  let size = 0;
  for (const character of text) {
    size += byteLength(character);
    if (size > maxBytes) break;
    kept += character;
  }
  return kept;
}

function extensionFor(written: string | undefined, mimeType: string): string {
  const expected = MIME_EXTENSIONS[mimeType];
  const isTheSameType = written?.toLowerCase().replace("jpeg", "jpg") === expected;
  return isTheSameType ? `.${written}` : `.${expected}`;
}

export function downloadableFileName(raw: string, mimeType: string): string {
  const name = raw
    .toWellFormed()
    .replace(INVISIBLE_CONTROLS, "")
    .replace(PATH_SEPARATORS, "_")
    .trim();
  const extension = extensionFor(KNOWN_EXTENSION.exec(name)?.[1], mimeType);
  const stem = name.replace(KNOWN_EXTENSION, "") || "file";
  return cutToBytes(stem, MAX_BYTES_IN_A_FILE_SYSTEM - byteLength(extension)) + extension;
}
