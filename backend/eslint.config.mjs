import importPlugin from "eslint-plugin-import";
import tsParser from "@typescript-eslint/parser";

// ---------------------------------------------------------------------------
// Architectural boundary enforcement (see docs/architecture.md).
//
// This is a modular monolith with hexagonal layering: dependencies point
// INWARD only.
//
//   http / repositories / infrastructure / services   (adapters — outermost)
//        │  may import ▼
//   app  (use-cases: pure functions, dependency-injected)
//        │  may import ▼
//   core (entities + ports: no framework, no I/O — innermost)
//
// Keeping the inner layers from importing outward is what keeps every domain
// module pre-shaped for later extraction into its own service. `no-restricted-
// paths` resolves real file paths, so it correctly separates the adapter dirs
// (src/repositories, src/services, src/infrastructure) from the like-named PORT
// dirs (src/core/ports/repositories, src/core/ports/services).
//
// This is not a full style-lint setup — it covers only the load-bearing
// boundary.
// ---------------------------------------------------------------------------

const ADAPTER_ZONES = ["./src/repositories", "./src/services", "./src/infrastructure"];

/** Zones forbidding `target` from importing any of the adapter/http dirs. */
function inwardOnlyZones(target, extra = []) {
  return [...ADAPTER_ZONES, "./src/http", ...extra].map((from) => ({
    target,
    from,
    message: `${target.replace("./src/", "")} must not import ${from.replace(
      "./src/",
      "",
    )} — depend on a port in core/ports (received via injected dependencies), never on an adapter directly.`,
  }));
}

// Inner layers must stay framework-free. Bare module names — no path collision.
const forbidFrameworks = {
  patterns: [
    {
      group: ["hono", "hono/**", "drizzle-orm", "drizzle-orm/**", "postgres"],
      message:
        "Inner layers (core, app) must stay framework-free (no hono/drizzle/postgres). Keep all I/O behind a port in core/ports.",
    },
  ],
};

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "public/**",
      "drizzle/**",
      "scripts/**",
      "eslint.config.mjs",
    ],
  },
  {
    files: ["src/**/*.ts"],
    plugins: { import: importPlugin },
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 2022, sourceType: "module" },
    },
    settings: {
      "import/resolver": {
        node: { extensions: [".ts", ".js", ".json"] },
      },
    },
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            // core: the innermost layer — may not import app or any adapter.
            ...inwardOnlyZones("./src/core", ["./src/app"]),
            // app: use-cases — may import only core; never adapters or http.
            ...inwardOnlyZones("./src/app"),
          ],
        },
      ],
    },
  },
  {
    // Frameworks are off-limits to the inner layers regardless of path.
    files: ["src/core/**/*.ts", "src/app/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", forbidFrameworks],
    },
  },
];
