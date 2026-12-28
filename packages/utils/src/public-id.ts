export const PUBLIC_ID_OUTPUTS = ["prefixed_uuid", "uuid", "compact"] as const;
export type PublicIdOutput = (typeof PUBLIC_ID_OUTPUTS)[number];
export const DEFAULT_PUBLIC_ID_OUTPUT = "prefixed_uuid" satisfies PublicIdOutput;

type PublicIdType = "user" | "org";

export interface PublicResource {
  id: string;
  publicId?: string | null;
}

export type PublicIdSelector =
  { id: string; publicId?: undefined } | { id?: undefined; publicId: string };

const SHORT_ID = /^[a-z]+_[1-9A-HJ-NP-Za-km-z]{16}$/;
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

export function parsePublicId(type: PublicIdType, value: string): PublicIdSelector | null {
  const prefix = `${type}_`;
  const prefixed = value.startsWith(prefix);
  if (prefixed && SHORT_ID.test(value)) {
    return { publicId: value };
  }
  const id = prefixed ? value.slice(prefix.length) : value;
  return isCanonicalUuid(id) ? { id } : null;
}

const isNamedBy = ({ id, publicId }: PublicResource, selector: PublicIdSelector) =>
  selector.id === undefined ? publicId === selector.publicId : id === selector.id;

export const findNamed = <Resource extends PublicResource>(
  resources: readonly Resource[] | undefined,
  selector: PublicIdSelector,
) => resources?.find((resource) => isNamedBy(resource, selector));
