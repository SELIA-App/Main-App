import type { HealthDto } from "../../entities/system";

export interface SystemGateway {
  /** `GET /health` — public. Build metadata of the running API. */
  health(): Promise<HealthDto>;
}
