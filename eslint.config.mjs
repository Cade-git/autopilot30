import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  {
    // Findings that were in the app before linting was set up. They warn, so new ones still show, but do not fail the run.
    rules: {
      "react/no-unescaped-entities": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  { files: ["components/onboarding/Onboarding.tsx"], rules: { "react-hooks/rules-of-hooks": "warn" } },
  {
    files: ["app/**", "components/**"],
    ignores: ["components/ui/motion.tsx", "components/ui/motionEngine.ts"],
    rules: { "no-restricted-imports": ["error", { paths: [{ name: "motion/react", message: "Import from @/components/ui/motion, so the animation engine stays out of the first download." }] }] },
  },
  // `useDevice` in the tests is a helper, not a React hook.
  { files: ["tests/**"], rules: { "react-hooks/rules-of-hooks": "off" } },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/sw.js"]),
]);
