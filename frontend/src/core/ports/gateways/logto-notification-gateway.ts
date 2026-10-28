import type { LogtoNotificationPage } from "../../entities/logto-notification";

export interface LogtoNotificationGateway {
  /** `GET /logto-notifications` — `system:admin`. No `q`: the latest 100; `q` (3+ chars): matches, up to 1000. */
  list(q: string | undefined): Promise<LogtoNotificationPage>;
}
