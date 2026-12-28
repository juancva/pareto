import { isUuid } from "./is-uuid.ts";

const PUBLIC_ID_OUTPUTS = ["prefixed_uuid", "uuid", "compact"] as const;
export type PublicIdOutput = (typeof PUBLIC_ID_OUTPUTS)[number];

type PublicIdType = "file" | "invite" | "org";

export type PublicResource = { id: string; publicId?: string | null };

const isCanonicalUuid = (value: string) =>
  value.length === 36 && value === value.toLowerCase() && isUuid(value);

export const toPublicIdOutput = (setting: unknown): PublicIdOutput =>
  PUBLIC_ID_OUTPUTS.find((output) => output === setting) ?? "prefixed_uuid";

export function formatPublicId(
  type: PublicIdType,
  { id, publicId }: PublicResource,
  output: PublicIdOutput = "prefixed_uuid",
): string {
  if (!isCanonicalUuid(id)) throw new Error("Expected a canonical UUID");
  if (output === "prefixed_uuid") return `${type}_${id}`;
  return output === "compact" && publicId ? publicId : id;
}

export type PublicIdSelector = { id: string } | { publicId: string };

const ALIAS = /^[a-z]+_[1-9A-HJ-NP-Za-km-z]{16}$/;

export function parsePublicId(type: PublicIdType, value: unknown): PublicIdSelector | null {
  if (typeof value !== "string") return null;
  const prefix = `${type}_`;
  const prefixed = value.startsWith(prefix);
  if (prefixed && value.length === prefix.length + 16 && ALIAS.test(value)) {
    return { publicId: value };
  }
  const uuid = prefixed ? value.slice(prefix.length) : value;
  if (uuid.length !== 36 || !isUuid(uuid)) return null;
  if (prefixed && uuid !== uuid.toLowerCase()) return null;
  return { id: uuid.toLowerCase() };
}

export function parseUuidOnly(type: "file" | "invite", value: unknown): string | null {
  const selector = parsePublicId(type, value);
  return selector && "id" in selector ? selector.id : null;
}
