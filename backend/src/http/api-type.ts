/**
 * Public entry for the frontend Hono RPC client. The backend bundles this into a
 * single self-contained declaration (`frontend/src/generated/api-types.d.ts`)
 * via `bun run gen:api-types`, so the frontend gets end-to-end route types
 * without importing backend source. Keep this a type-only re-export.
 */
export type { ApiType } from "./create-app";
