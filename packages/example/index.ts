import { joinWords } from "./lib/join-words";

export const toSlug = (title: string) => joinWords(title.normalize("NFD").toLowerCase());
