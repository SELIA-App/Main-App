import type { Principal } from "../core";

export interface RequestContext {
  requestId: string;
  startedAt: number;
}

export interface AppEnv {
  Variables: {
    requestContext: RequestContext;
    principal: Principal;
    /**
     * Set by a handler whose write turned out to be a no-op (e.g. an
     * auto-save with unchanged values) so the audit middleware skips it.
     */
    auditSkip?: boolean;
  };
}
