const VARIABLE = /\{\{([a-z_]+)\}\}/g;
const VARIABLE_OR_BRACES = /\{\{([a-z_]+)\}\}|\{+[^{}]*\}*|\}+/g;
const MAX_QUOTED_LENGTH = 40;

export function unknownVariables(text: string, known: readonly string[]): string[] {
  return [...text.matchAll(VARIABLE_OR_BRACES)]
    .filter(([, name]) => !name || !known.includes(name))
    .map(([written]) => written.trim().slice(0, MAX_QUOTED_LENGTH));
}

export function fillVariables(text: string, values: Record<string, string>): string {
  return text.replace(VARIABLE, (written, name: string) => values[name] ?? written);
}
