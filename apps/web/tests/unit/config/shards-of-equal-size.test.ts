// @vitest-environment node
import { describe, expect, it } from "vitest";
import { shardOf } from "../../utils/shards-of-equal-size";

const files = [90, 10, 40, 40, 30, 5].map((size, at) => ({ file: `tests/${at}.test.ts`, size }));
const shards = (entries: typeof files) =>
  [1, 2, 3].map((index) => shardOf(entries, { index, count: 3 }).map(({ file }) => file));

describe("the files of each runner", () => {
  it("cover every file once", () => {
    expect(shards(files).flat().sort()).toEqual(files.map(({ file }) => file).sort());
  });

  it("weigh about the same, so no runner waits long for another", () => {
    const weights = [1, 2, 3].map((index) =>
      shardOf(files, { index, count: 3 }).reduce((sum, { size }) => sum + size, 0),
    );
    expect(weights).toEqual([90, 70, 55]);
  });

  it("are the same whatever the order in which a runner finds them", () => {
    expect(shards(files.toReversed())).toEqual(shards(files));
  });
});
