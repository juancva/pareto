import { isUuid } from "./is-uuid.ts";

type PublicIdType = "file" | "invite" | "org";

export function formatPublicId<Type extends PublicIdType>(
  type: Type,
  uuid: string,
): `${Type}_${string}` {
  if (uuid.length !== 36 || uuid !== uuid.toLowerCase() || !isUuid(uuid)) {
    throw new Error("Expected a canonical UUID");
  }
  return `${type}_${uuid}`;
}

export function parsePublicId(type: PublicIdType, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const prefix = `${type}_`;
  const prefixed = value.startsWith(prefix);
  const uuid = prefixed ? value.slice(prefix.length) : value;
  if (uuid.length !== 36 || !isUuid(uuid)) return null;
  if (prefixed && uuid !== uuid.toLowerCase()) return null;
  return uuid.toLowerCase();
}
