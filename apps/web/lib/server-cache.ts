import "server-only";

import { unstable_cache, updateTag } from "next/cache";

export function serverCache<Args extends unknown[], Reply>(
  tag: string,
  load: (...args: Args) => Promise<Reply>,
) {
  return {
    read: unstable_cache(load, [tag], { tags: [tag], revalidate: 300 }),
    clear: () => updateTag(tag),
  };
}

export const limitStaticPageTo = async (seconds: number): Promise<void> => {
  await unstable_cache(async () => true, ["static-page-limit"], { revalidate: seconds })();
};
