// @vitest-environment node
import { expect, it } from "vitest";

import { lintPlanted } from "./lint-planted";

const inCatch = (parameter: string, thrown: string) => `declare function load(): string;
declare class AppError extends Error {
  constructor(code: string, options?: { cause?: unknown });
}
export function read() {
  try {
    return load();
  } catch ${parameter}{
    if (${parameter ? "error" : "load()"}) throw ${thrown};
    return new AppError("a");
  }
}
`;
const rejected = [
  { what: "an Error without its cause", code: inCatch("(error) ", 'new Error("x")') },
  { what: "an Error from a catch that ignores it", code: inCatch("", 'new Error("x")') },
  { what: "an AppError without its cause", code: inCatch("(error) ", 'new AppError("x")') },
].map((sample, index) => ({ ...sample, path: `apps/web/lib/lost-${index}.ts` }));
const accepted = [
  inCatch("(error) ", 'new Error("x", { cause: error })'),
  inCatch("(error) ", 'new AppError("x", { cause: error })'),
].map((code, index) => ({ code, path: `apps/web/lib/kept-${index}.ts` }));

const broken = lintPlanted([...rejected, ...accepted]);

it.each(rejected)("rejects $what", ({ path }) => {
  expect(broken.get(path)).toHaveLength(1);
});

it.each(accepted)("accepts a rethrow that keeps its cause", ({ path }) => {
  expect(broken.get(path)).toEqual([]);
});
