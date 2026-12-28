import { liveReads } from "./live-reads.mjs";
import { noComments } from "./no-comments.mjs";

const localRules = {
  meta: { name: "local" },
  rules: { "live-reads": liveReads, "no-comments": noComments },
};

export default localRules;
