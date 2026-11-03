import type {
  ListLogtoNotificationsQuery,
  LogtoNotificationPage,
} from "../../entities/logto-notification";

/**
 * Read access to the Logto notification log kept by the webhooks-handler
 * service (an outbound, token-secured REST dependency — see
 * `outbound-service-directory.ts`).
 */
export interface LogtoNotificationLog {
  /**
   * One page of the entries matching every given filter, newest first. `q`
   * (3+ characters) matches entries whose Logto user id equals it or whose
   * subject contains it.
   *
   * @throws LogtoNotificationsNotConfiguredError when the integration has no URL/token
   * @throws LogtoNotificationsUnavailableError when the service fails or is unreachable
   */
  search(filter: ListLogtoNotificationsQuery): Promise<LogtoNotificationPage>;
}
