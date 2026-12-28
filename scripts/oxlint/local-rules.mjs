import { noComments } from "./no-comments.mjs";
import { noRelativeLocation } from "./no-relative-location.mjs";

const localRules = {
  meta: { name: "local" },
  rules: { "no-comments": noComments, "no-relative-location": noRelativeLocation },
};

export default localRules;
