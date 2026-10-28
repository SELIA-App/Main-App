import type { LogtoNotificationLog } from "../core";
import { env } from "../config/env";
import { createHttpLogtoNotificationLog } from "../infrastructure/logto/notification-log";

export const logtoNotificationLog: LogtoNotificationLog =
  createHttpLogtoNotificationLog({
    baseUrl: env.LOGTO_AUDIT_URL,
    token: env.LOGTO_AUDIT_TOKEN,
  });
