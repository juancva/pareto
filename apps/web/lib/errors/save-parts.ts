import { errorText } from "@repo/db/errors";

export interface SavePart<Key extends string> {
  key: Key;
  label: string;
  save: () => Promise<unknown>;
}

export interface PartsFailure<Key extends string> {
  saved: SavePart<Key>[];
  notSaved: SavePart<Key>[];
  error: unknown;
}

export async function savePartsInOrder<Key extends string>(
  parts: SavePart<Key>[],
): Promise<PartsFailure<Key> | null> {
  for (const [index, part] of parts.entries()) {
    try {
      await part.save();
    } catch (error) {
      return { saved: parts.slice(0, index), notSaved: parts.slice(index), error };
    }
  }
  return null;
}

export function partsSummary<Key extends string>(
  { saved, notSaved, error }: PartsFailure<Key>,
  { withReason }: { withReason: boolean },
): string {
  const labels = (parts: SavePart<Key>[]) => parts.map((part) => part.label).join(", ");
  return [
    ...(saved.length > 0 ? [`Saved: ${labels(saved)}.`] : []),
    `Not saved: ${labels(notSaved)}.`,
    ...(withReason ? [errorText(error)] : []),
  ].join(" ");
}
