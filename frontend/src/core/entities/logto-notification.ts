/**
 * One Logto notification (`GET /logto-notifications`, `system:admin`): a code
 * Logto sent by e-mail or SMS, or a webhook about a user. `handler` and `trigger`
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
  /** Why it was sent: SignIn, Register, … (e-mail/SMS); User.Created, … (webhooks). */
  trigger: string | null;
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

/** One page of the log, newest first. */
export interface LogtoNotificationPage {
  entries: LogtoNotificationDto[];
  /** How many entries match the filters, across all pages. */
  total: number;
  /** 1-based. */
  page: number;
  size: number;
}

/** Server-side filters; every given one must match, a list matches any of its values. */
export interface LogtoNotificationFilter {
  /** E-mail, phone or Logto ID, 3+ characters. */
  q?: string;
  surface?: "connector" | "hook";
  handler?: string[];
  trigger?: string[];
  outcome?: LogtoNotificationOutcome[];
  /** ISO instant, inclusive. */
  from?: string;
  /** ISO instant, exclusive. */
  to?: string;
}
