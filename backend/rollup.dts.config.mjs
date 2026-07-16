import dts from "rollup-plugin-dts";

/**
 * Bundles the emitted backend declarations into ONE self-contained file that the
 * frontend Hono RPC client consumes (`hc<ApiType>`). Run via `bun run
 * gen:api-types` (which emits `dist-types/` first). `hono/*` is kept external so
 * the type resolves against the FRONTEND's own hono install — that alignment is
 * what makes `hc<ApiType>` typecheck. Everything else is inlined so the frontend
 * needs no backend-internal packages (drizzle, jose, …).
 */
const banner = `// AUTO-GENERATED — do not edit by hand.
// Source: backend \`bun run gen:api-types\` (tsc --emitDeclarationOnly + rollup-plugin-dts).
// Regenerate whenever backend routes/schemas change; CI enforces freshness.
`;

export default {
  input: "dist-types/http/api-type.d.ts",
  output: {
    file: "../frontend/src/generated/api-types.d.ts",
    format: "es",
    banner,
  },
  external: [/^hono(\/|$)/],
  plugins: [dts({ respectExternal: false })],
};
