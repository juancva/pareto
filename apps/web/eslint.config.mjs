import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // React Compiler lint: downgrade setState-in-effect to warn until Compiler
    // is enabled. setMounted(true) in useEffect is a standard SSR hydration
    // pattern (ADR-0024).
    rules: {
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    // Tiptap vendor code: do not touch these files (merge-conflict risk on upgrades).
    // set-state-in-effect fires in vendor code that uses matchMedia listeners; this
    // is a known Tiptap pattern, not a bug in our codebase.
    files: ["components/ui/minimal-tiptap/**"],
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
