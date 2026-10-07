/**
 * `GET /health` (public): the API's CI-stamped build metadata plus when the
 * process started. Local/dev builds report `commit: "dev"`,
 * `compiledAt: "unset"`, `source: "local"`.
 */
export interface HealthDto {
  status: "UP";
  /** Full commit SHA the image was built from. */
  commit: string;
  /** ISO-8601 UTC build time. */
  compiledAt: string;
  /** Branch or tag the build came from, e.g. `main` or `v1.4.0`. */
  source: string;
  startTime: string;
}
