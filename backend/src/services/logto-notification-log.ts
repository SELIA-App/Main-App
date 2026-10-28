import type { LogtoNotificationLog } from "../core";
import { env } from "../config/env";
import { createHttpLogtoNotificationLog } from "../infrastructure/logto/notification-log";

export const logtoNotificationLog: LogtoNotificationLog =
  createHttpLogtoNotificationLog({
    baseUrl: env.LOGTO_CONNECTORS_URL,
    token: env.LOGTO_CONNECTORS_TOKEN,
  });
