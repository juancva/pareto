export const PUBLIC_ID_OUTPUTS = ["prefixed_uuid", "uuid", "compact"] as const;
export type PublicIdOutput = (typeof PUBLIC_ID_OUTPUTS)[number];
export const DEFAULT_PUBLIC_ID_OUTPUT = "prefixed_uuid" satisfies PublicIdOutput;

type PublicIdType = "user" | "org";

export interface PublicResource {
  id: string;
  publicId?: string | null;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isCanonicalUuid = (value: string) => value.length === 36 && UUID.test(value);

export const toPublicIdOutput = (setting: unknown): PublicIdOutput =>
  PUBLIC_ID_OUTPUTS.find((output) => output === setting) ?? DEFAULT_PUBLIC_ID_OUTPUT;

export function formatPublicId(
  type: PublicIdType,
  { id, publicId }: PublicResource,
  output: PublicIdOutput,
): string {
  if (!isCanonicalUuid(id)) throw new Error("Expected a canonical UUID");
  if (output === "prefixed_uuid") return `${type}_${id}`;
  return output === "compact" && publicId ? publicId : id;
}

export function parsePublicId(type: PublicIdType, value: string): string | null {
  const prefix = `${type}_`;
  const uuid = value.startsWith(prefix) ? value.slice(prefix.length) : value;
  return isCanonicalUuid(uuid) ? uuid : null;
}
