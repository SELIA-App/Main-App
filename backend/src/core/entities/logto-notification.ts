import { z } from "zod";

/**
 * One entry of the Logto notification log: an e-mail/SMS Logto asked the
 * webhooks-handler service to send (surface `connector`), or a Logto webhook
 * the service handled (surface `hook`). The log is owned by that service and
 * read over REST (see `LogtoNotificationLog`).
 *
 * `handler` and `trigger` stay plain strings: the service may add values the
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
  /** Why it was sent. Connectors: SignIn, Register, …; hooks: PostRegister, User.Created, …. */
  trigger: z.string().nullable(),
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

/** One page of the log, newest first. */
export const logtoNotificationPageSchema = z.object({
  entries: z.array(logtoNotificationSchema),
  /** How many entries match the filters, across all pages. */
  total: z.number().int(),
  /** 1-based. */
  page: z.number().int(),
  size: z.number().int(),
});
export type LogtoNotificationPage = z.infer<typeof logtoNotificationPageSchema>;

/** A notification with the Logto display name of its user, when resolvable. */
export const logtoNotificationViewSchema = logtoNotificationSchema.extend({
  userName: z.string().nullable(),
});
export type LogtoNotificationView = z.infer<typeof logtoNotificationViewSchema>;

export const logtoNotificationPageViewSchema = logtoNotificationPageSchema.extend({
  entries: z.array(logtoNotificationViewSchema),
});
export type LogtoNotificationPageView = z.infer<
  typeof logtoNotificationPageViewSchema
>;

/** Searches need at least this many characters (the upstream rejects fewer). */
export const LOGTO_NOTIFICATION_MIN_QUERY_LENGTH = 3;

/** Only digits, spaces, `+`, `-`, `(`, `)` — a typed phone number. */
export const PHONE_LIKE_QUERY = /^[\d\s+\-()]+$/;

/** Entries per page: the upstream caps it at 100. */
export const LOGTO_NOTIFICATION_MAX_PAGE_SIZE = 100;

/** A repeatable query parameter (`?x=a&x=b`), always read as an array. */
function repeatable<T extends z.ZodType>(item: T) {
  return z
    .union([item, z.array(item)])
    .transform((value): z.output<T>[] => (Array.isArray(value) ? value : [value]));
}

/**
 * `GET /logto-notifications` filters. Every given filter must match; a
 * repeated one matches any of its values. Newest first, paged by `page`.
 */
export const listLogtoNotificationsQuerySchema = z
  .object({
    /** E-mail, phone or Logto user id: that user's entries, or those whose recipient contains it. */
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
    surface: z.enum(["connector", "hook"]).optional(),
    handler: repeatable(z.string().min(1)).optional(),
    trigger: repeatable(z.string().min(1)).optional(),
    outcome: repeatable(logtoNotificationOutcomeSchema).optional(),
    /** Only entries received at or after this instant (ISO 8601). */
    from: z.iso.datetime({ offset: true }).optional(),
    /** Only entries received strictly before this instant (ISO 8601). */
    to: z.iso.datetime({ offset: true }).optional(),
    /** 1-based; a page past the end has no entries. */
    page: z.coerce.number().int().min(1).max(2_147_483_647).default(1),
    size: z.coerce
      .number()
      .int()
      .min(1)
      .max(LOGTO_NOTIFICATION_MAX_PAGE_SIZE)
      .default(50),
  })
  .refine(
    (query) =>
      !query.from || !query.to || Date.parse(query.to) > Date.parse(query.from),
    { message: "Краят на периода трябва да е след началото", path: ["to"] },
  );
export type ListLogtoNotificationsQuery = z.infer<
  typeof listLogtoNotificationsQuerySchema
>;
