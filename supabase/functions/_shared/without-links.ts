const ZERO_WIDTH_SPACE = "\u200b";

export function withoutLinks(text: string): string {
  return text.replace(/[.:/@]/g, `$&${ZERO_WIDTH_SPACE}`);
}
