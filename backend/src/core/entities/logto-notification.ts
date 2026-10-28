import { z } from "zod";

/**
 * One entry of the Logto notification log: an e-mail/SMS Logto asked the
 * webhooks-handler service to send (surface `connector`), or a Logto webhook
 * the service handled (surface `hook`). The log is owned by that service and
 * read over REST (see `LogtoNotificationLog`).
 *
 * `handler` and `event` stay plain strings: the service may add values the
 * backend does not know yet, and they must pass through untouched.
 */
export const logtoNotificationOutcomeSchema = z.enum([
  "success",
  "no_op",
  "skipped",
  "failed",
  "rejected",
]);
export type LogtoNotificationOutcome = z.infer<
  typeof logtoNotificationOutcomeSchema
>;

export const logtoNotificationSchema = z.object({
  id: z.number().int(),
  receivedAt: z.string(),
  surface: z.enum(["connector", "hook"]),
  /** `email`, `sms`, `user-identity-sync`, `user-backup`, … */
  handler: z.string(),
  /** Connectors: SignIn, Register, …; hooks: PostRegister, User.Created, …. */
  event: z.string().nullable(),
  /** Connectors: recipient e-mail or phone (digits only); hooks: Logto user id. */
  subject: z.string().nullable(),
  /** Linked asynchronously for connector entries, so possibly null. */
  logtoUserId: z.string().nullable(),
  outcome: logtoNotificationOutcomeSchema,
  detail: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  statusCode: z.number().int(),
  appSha: z.string().nullable(),
});
export type LogtoNotification = z.infer<typeof logtoNotificationSchema>;

export const logtoNotificationPageSchema = z.object({
  entries: z.array(logtoNotificationSchema),
  /** True when more matches exist than the 1000 returned. */
  truncated: z.boolean(),
});
export type LogtoNotificationPage = z.infer<typeof logtoNotificationPageSchema>;

/** A notification with the Logto display name of its user, when resolvable. */
export const logtoNotificationViewSchema = logtoNotificationSchema.extend({
  userName: z.string().nullable(),
});
export type LogtoNotificationView = z.infer<typeof logtoNotificationViewSchema>;

export const logtoNotificationPageViewSchema = z.object({
  entries: z.array(logtoNotificationViewSchema),
  truncated: z.boolean(),
});
export type LogtoNotificationPageView = z.infer<
  typeof logtoNotificationPageViewSchema
>;

/** Searches need at least this many characters (the upstream rejects fewer). */
export const LOGTO_NOTIFICATION_MIN_QUERY_LENGTH = 3;

/** Only digits, spaces, `+`, `-`, `(`, `)` — a typed phone number. */
export const PHONE_LIKE_QUERY = /^[\d\s+\-()]+$/;

export const listLogtoNotificationsQuerySchema = z.object({
  /** E-mail, phone or Logto user id; without it the latest 100 entries. */
  q: z
    .string()
    .trim()
    .min(LOGTO_NOTIFICATION_MIN_QUERY_LENGTH)
    // A phone is searched by its digits, so those alone must reach the minimum.
    .refine(
      (q) =>
        !PHONE_LIKE_QUERY.test(q) ||
        q.replace(/\D/g, "").length >= LOGTO_NOTIFICATION_MIN_QUERY_LENGTH,
      "Телефонът трябва да съдържа поне 3 цифри",
    )
    .optional(),
});
export type ListLogtoNotificationsQuery = z.infer<
  typeof listLogtoNotificationsQuerySchema
>;
