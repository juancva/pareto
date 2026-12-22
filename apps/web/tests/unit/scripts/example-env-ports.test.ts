// @vitest-environment node
import { expect, it } from "vitest";

import { exampleLinesThatDisagree, readCheckout } from "../../utils/checkout-addresses";

const config = readCheckout("supabase/config.toml");

it.each(["apps/web/.env.example", "supabase/functions/.env.example"])(
  "%s uses the ports of supabase/config.toml",
  (file) => {
    const env = readCheckout(file);
    expect(env).toMatch(/^NEXT_PUBLIC_SITE_URL=http:\/\/localhost:\d+$/m);
    expect(exampleLinesThatDisagree(config, env)).toEqual([]);
    expect(
      exampleLinesThatDisagree(
        config,
        "NEXT_PUBLIC_SITE_URL=http://localhost:1\nSUPABASE_URL=http://127.0.0.1:2\nA=b",
      ),
    ).toHaveLength(2);
    expect(
      exampleLinesThatDisagree(
        config,
        "REDIS_URL=redis://localhost:6379\nSEARCH_URL=http://127.0.0.1:7700",
      ),
    ).toEqual([]);
  },
);
