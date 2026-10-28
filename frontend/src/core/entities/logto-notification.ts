/**
 * One Logto notification (`GET /logto-notifications`, `system:admin`): a code
 * Logto sent by e-mail or SMS, or a webhook about a user. `handler` and `event`
 * are open strings — the server passes through values it does not know.
 */
export type LogtoNotificationOutcome =
  | "success"
  | "no_op"
  | "skipped"
  | "failed"
  | "rejected";

export interface LogtoNotificationDto {
  id: number;
  /** ISO timestamp. */
  receivedAt: string;
  surface: "connector" | "hook";
  handler: string;
  event: string | null;
  /** Connector: recipient e-mail or phone (digits); hook: Logto user id. */
  subject: string | null;
  logtoUserId: string | null;
  outcome: LogtoNotificationOutcome;
  detail: string | null;
  durationMs: number | null;
  statusCode: number;
  appSha: string | null;
  /** Logto display name of the user, when resolvable. */
  userName: string | null;
}

export interface LogtoNotificationPage {
  entries: LogtoNotificationDto[];
  /** More matches exist than the 1000 returned. */
  truncated: boolean;
}
