const ACCENTS = /\p{Mark}/gu;
const WORDS = /[a-z0-9]+/g;

export const joinWords = (text: string) =>
  (text.replaceAll(ACCENTS, "").match(WORDS) ?? []).join("-");
