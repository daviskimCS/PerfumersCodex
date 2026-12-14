import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Worktrees the Claude Code app creates for other sessions. Each is a
    // separate checkout with its own config and dependencies, and ESLint 10
    // lints a folder with the config file nearest to it, so without this a
    // half-finished branch there could fail `npm run lint` here.
    ".claude/**",
  ]),
]);

export default eslintConfig;
