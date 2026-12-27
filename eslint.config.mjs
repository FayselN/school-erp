import boundaries from "eslint-plugin-boundaries";
import tsParser from "@typescript-eslint/parser";

export default [
  {
    files: ["apps/**/*.ts", "packages/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: "module"
      }
    },
    plugins: { boundaries },
    settings: {
      "boundaries/include": ["apps/**/*.ts", "packages/**/*.ts"],
      "boundaries/elements": [
        { type: "kernel", pattern: "apps/api/src/kernel/**", mode: "file" },
        // Explicit public facade entry points per domain module
        { type: "domain-facade", pattern: "apps/api/src/modules/*/index.ts", capture: ["module"], mode: "file" },
        // Internal domain files (controllers, services, repositories, sql)
        { type: "domain-internal", pattern: "apps/api/src/modules/*/**", capture: ["module"], mode: "file" },
        { type: "api-entry", pattern: "apps/api/src/*.ts", mode: "file" },
        { type: "worker", pattern: "apps/{worker,maintenance-worker,outbox-relay}/src/**", mode: "file" },
        { type: "kms-worker", pattern: "apps/kms-worker/src/**", mode: "file" },
        { type: "web", pattern: "apps/web/src/**", mode: "file" },
        { type: "pkg-kms", pattern: "packages/kms-adapter/**", mode: "file" },
        { type: "pkg-jcs", pattern: "packages/jcs-vectors/**", mode: "file" },
        { type: "pkg-shared", pattern: "packages/{contracts,i18n}/**", mode: "file" }
      ]
    },
    rules: {
      // Enforce that every TS file in apps/ and packages/ is classified
      "boundaries/no-unknown-files": "error",
      "boundaries/no-unknown": "error",
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            // Kernel may import shared packages only
            { from: "kernel", allow: ["kernel", "pkg-jcs", "pkg-shared"] },
            // Domain facades and internals may import kernel, own module, or ANOTHER module's facade ONLY
            {
              from: ["domain-facade", "domain-internal"],
              allow: [
                "kernel",
                "pkg-jcs",
                "pkg-shared",
                ["domain-internal", { module: "${from.module}" }],
                "domain-facade"
              ]
            },
            // API root entry may wire kernel and domain facades
            { from: "api-entry", allow: ["kernel", "domain-facade", "pkg-shared"] },
            // Non-KMS workers
            { from: "worker", allow: ["worker", "pkg-kms", "pkg-jcs", "pkg-shared"] },
            // KMS worker: strictly kms-adapter + jcs-vectors only (zero domain modules)
            { from: "kms-worker", allow: ["kms-worker", "pkg-kms", "pkg-jcs"] },
            // Web frontend
            { from: "web", allow: ["web", "pkg-jcs", "pkg-shared"] }
          ]
        }
      ]
    }
  },
  // Ban PostgreSQL drivers strictly inside apps/kms-worker (not in apps/api or maintenance-worker)
  {
    files: ["apps/kms-worker/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["pg", "pg-*", "postgres", "drizzle-orm*", "prisma*"],
              message: "PostgreSQL drivers are strictly banned in apps/kms-worker."
            }
          ]
        }
      ]
    }
  }
];
