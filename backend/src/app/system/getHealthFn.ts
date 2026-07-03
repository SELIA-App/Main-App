import { version } from "../../version";

/** Captured once when the process boots (module first loaded at server start). */
const startTime = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export interface Health {
  status: "UP";
  commit: string;
  compiledAt: string;
  source: string;
  startTime: string;
}

/** Build metadata (CI-stamped) merged with runtime process info. */
export function getHealthFn(): Health {
  return {
    status: "UP",
    commit: version.commit,
    compiledAt: version.compiledAt,
    source: version.source,
    startTime,
  };
}
