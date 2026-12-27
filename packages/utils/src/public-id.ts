type PublicIdType = "user" | "org";
type PublicId<Type extends PublicIdType> = `${Type}_${string}`;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function formatPublicId<Type extends PublicIdType>(
  type: Type,
  uuid: string,
): PublicId<Type> {
  if (uuid.length !== 36 || !UUID.test(uuid)) throw new Error("Expected a canonical UUID");
  return `${type}_${uuid}`;
}

export function parsePublicId(type: PublicIdType, value: string): string | null {
  const prefix = `${type}_`;
  const uuid = value.startsWith(prefix) ? value.slice(prefix.length) : value;
  return uuid.length === 36 && UUID.test(uuid) ? uuid : null;
}
