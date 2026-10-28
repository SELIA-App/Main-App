import type { LogtoNotificationPage } from "../../entities/logto-notification";

/**
 * Read access to the Logto notification log kept by the webhooks-handler
 * service (an outbound, token-secured REST dependency — see
 * `outbound-service-directory.ts`).
 */
export interface LogtoNotificationLog {
  /**
   * Without `query`: the latest 100 entries. With one (3+ characters): entries
   * whose Logto user id equals it or whose subject contains it, up to 1000.
   * Newest first.
   *
   * @throws LogtoNotificationsNotConfiguredError when the integration has no URL/token
   * @throws LogtoNotificationsUnavailableError when the service fails or is unreachable
   */
  search(query?: string): Promise<LogtoNotificationPage>;
}
