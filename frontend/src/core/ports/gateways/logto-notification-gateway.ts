import type {
  LogtoNotificationFilter,
  LogtoNotificationPage,
} from "../../entities/logto-notification";

export interface LogtoNotificationGateway {
  /** `GET /logto-notifications` — `system:admin`. One page (1-based, up to 100 entries) of the matches, newest first. */
  list(
    filter: LogtoNotificationFilter & { page: number; size: number },
  ): Promise<LogtoNotificationPage>;
}
