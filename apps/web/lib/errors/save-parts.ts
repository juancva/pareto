import { errorText } from "@repo/db/errors";

export interface SavePart<Key extends string> {
  key: Key;
  label: string;
  save: () => Promise<unknown>;
}

export interface FailedPart<Key extends string> {
  key: Key;
  label: string;
  error: unknown;
}

export interface PartsResult<Key extends string> {
  saved: SavePart<Key>[];
  failed: FailedPart<Key>[];
}

export async function saveParts<Key extends string>(
  parts: SavePart<Key>[],
): Promise<PartsResult<Key>> {
  const results = await Promise.allSettled(parts.map((part) => part.save()));
  const failed = parts.flatMap(({ key, label }, index) => {
    const result = results[index];
    return result.status === "rejected" ? [{ key, label, error: result.reason as unknown }] : [];
  });
  return { saved: parts.filter((_part, index) => results[index].status === "fulfilled"), failed };
}

export function partsSummary<Key extends string>(
  { saved, failed }: PartsResult<Key>,
  shownElsewhere: (part: FailedPart<Key>) => boolean,
): string {
  const labels = (parts: { label: string }[]) => parts.map((part) => part.label).join(", ");
  const reasons = failed
    .filter((part) => !shownElsewhere(part))
    .map(({ error }) => errorText(error));
  return [
    ...(saved.length > 0 ? [`Saved: ${labels(saved)}.`] : []),
    `Not saved: ${labels(failed)}.`,
    ...new Set(reasons),
  ].join(" ");
}
