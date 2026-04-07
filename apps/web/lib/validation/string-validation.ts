import { z } from "zod/v4";

/**
 * Zod string that trims whitespace before validation.
 * Use for all text inputs where leading/trailing spaces are meaningless.
 *
 * @example trimmedString().min(1, "Name is required")
 */
export function trimmedString() {
  return z.string().transform((s) => s.trim());
}

/**
 * Zod string that rejects whitespace-only input after trimming.
 * Stricter than trimmedString(): ensures the value has real content.
 *
 * @example nonWhitespaceString("Name is required")
 */
export function nonWhitespaceString(message = "This field cannot be empty") {
  return z
    .string()
    .transform((s) => s.trim())
    .refine((s) => s.length > 0, message);
}
