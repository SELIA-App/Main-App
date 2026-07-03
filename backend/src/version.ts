/**
 * Build metadata surfaced at `GET /api/health`.
 *
 * CI OVERWRITES this file at build time — stamping the real commit SHA, compile
 * timestamp (ISO-8601 UTC), and source branch — before the image is built. The
 * values below are the local/dev defaults.
 *
 * Only build-time fields belong here. Runtime fields (startTime, status) are
 * composed by getHealthFn.
 */
export const version = {
  commit: "dev",
  compiledAt: "unset",
  source: "local",
};
