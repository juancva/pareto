import type { ReadName } from "./read-map.generated";

export const SERVER_READS = [
  "get_public_app_settings",
  "get_legal_page",
] as const satisfies readonly ReadName[];
