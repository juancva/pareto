import { statSync } from "node:fs";
import { BaseSequencer, type TestSpecification } from "vitest/node";

export function shardOf<T extends { file: string; size: number }>(
  files: T[],
  { index, count }: { index: number; count: number },
): T[] {
  const shards = Array.from({ length: count }, () => ({ size: 0, files: [] as T[] }));
  const largestFirst = files.toSorted(
    (a, b) => b.size - a.size || (a.file < b.file ? -1 : Number(a.file > b.file)),
  );
  for (const entry of largestFirst) {
    const smallest = shards.reduce((best, shard) => (shard.size < best.size ? shard : best));
    smallest.files.push(entry);
    smallest.size += entry.size;
  }
  return shards[index - 1]?.files ?? [];
}

export class ShardsOfEqualSize extends BaseSequencer {
  override shard(specifications: TestSpecification[]): Promise<TestSpecification[]> {
    const { shard } = this.ctx.config;
    if (!shard) return Promise.resolve(specifications);
    const files = specifications.map((specification) => ({
      specification,
      file: specification.moduleId,
      size: statSync(specification.moduleId).size,
    }));
    return Promise.resolve(shardOf(files, shard).map(({ specification }) => specification));
  }
}
