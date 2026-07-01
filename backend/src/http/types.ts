import type { Principal } from "../core";

export interface RequestContext {
  requestId: string;
  startedAt: number;
}

export interface AppEnv {
  Variables: {
    requestContext: RequestContext;
    principal: Principal;
  };
}
