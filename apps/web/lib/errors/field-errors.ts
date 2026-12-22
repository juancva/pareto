interface Issue {
  path: PropertyKey[];
  message: string;
}

export function firstErrorByField<Field extends string>(
  issues: readonly Issue[],
): Partial<Record<Field, string>> {
  const errors: Partial<Record<string, string>> = {};
  for (const { path, message } of issues) errors[String(path[0])] ??= message;
  return errors as Partial<Record<Field, string>>;
}
