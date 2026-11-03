import type {
  LogtoNotificationDto,
  LogtoNotificationFilter,
  LogtoNotificationOutcome,
} from "@/core/entities";

/** What an entry is: an e-mail, an SMS or a webhook. */
export type NotificationKind = "email" | "sms" | "webhook";

/** Hooks are webhooks whatever their handler; connectors split by handler. Unknown connectors count as webhooks. */
export function notificationKind(entry: LogtoNotificationDto): NotificationKind {
  if (entry.surface === "hook") return "webhook";
  if (entry.handler === "email") return "email";
  if (entry.handler === "sms") return "sms";
  return "webhook";
}

export const KIND_FILTER_LABELS: Record<NotificationKind, string> = {
  email: "Имейл",
  sms: "SMS",
  webhook: "Webhook",
};

/** The „Вид“ filter's options. */
export const KIND_OPTIONS = (["email", "sms", "webhook"] as const).map(
  (kind) => ({ value: kind, label: KIND_FILTER_LABELS[kind] }),
);

/** The known webhooks' handlers; `user-name-sync` is `user-identity-sync`'s former name. */
const HOOK_HANDLERS = ["user-identity-sync", "user-backup", "user-name-sync"];

/**
 * The server-side filter for the ticked kinds; none or all ticked is no
 * filter. Kinds of one surface filter by it, so a new webhook is still a
 * webhook. E-mail or SMS together with webhooks can only be named handler by
 * handler, which covers the known webhooks alone.
 */
export function kindFilter(
  kinds: readonly NotificationKind[],
): LogtoNotificationFilter {
  const email = kinds.includes("email");
  const sms = kinds.includes("sms");
  const webhook = kinds.includes("webhook");
  if (email === sms && sms === webhook) return {};
  if (!webhook) {
    return email && sms
      ? { surface: "connector" }
      : { handler: [email ? "email" : "sms"] };
  }
  if (!email && !sms) return { surface: "hook" };
  return { handler: [email ? "email" : "sms", ...HOOK_HANDLERS] };
}

const HOOK_HANDLER_LABELS: Record<string, string> = {
  "user-identity-sync": "Webhook: синхронизация",
  "user-backup": "Webhook: архив",
};

/** The „Вид“ column; unknown handlers show their raw name. */
export function kindLabel(entry: LogtoNotificationDto): string {
  const kind = notificationKind(entry);
  if (kind === "email" || kind === "sms") return KIND_FILTER_LABELS[kind];
  return HOOK_HANDLER_LABELS[entry.handler] ?? `Webhook: ${entry.handler}`;
}

/** The known triggers, in the order the „Повод“ filter lists them. */
export const TRIGGER_LABELS: Record<string, string> = {
  SignIn: "Вход",
  Register: "Регистрация",
  ForgotPassword: "Забравена парола",
  Continue: "Продължаване",
  Generic: "Общо",
  PostRegister: "Регистриран",
  "User.Created": "Създаден",
  "User.Data.Updated": "Данни променени",
  "User.Deleted": "Изтрит",
};

/** The „Повод“ column; unknown values show raw, none shows „—“. */
export function triggerLabel(trigger: string | null): string {
  if (trigger === null) return "—";
  return TRIGGER_LABELS[trigger] ?? trigger;
}

export const OUTCOME_LABELS: Record<LogtoNotificationOutcome, string> = {
  success: "Успешно",
  no_op: "Без промяна",
  skipped: "Пропуснато",
  failed: "Неуспешно",
  rejected: "Отказано",
};

export const OUTCOME_BADGE: Record<
  LogtoNotificationOutcome,
  "success" | "neutral" | "warning" | "destructive"
> = {
  success: "success",
  no_op: "neutral",
  skipped: "warning",
  failed: "destructive",
  rejected: "destructive",
};

const FAILURES: LogtoNotificationOutcome[] = ["failed", "rejected"];

export function isFailure(outcome: LogtoNotificationOutcome): boolean {
  return FAILURES.includes(outcome);
}

/** The „Резултат“ filter's options: both failures together, then each outcome. */
export const OUTCOME_FILTERS: Record<string, { label: string; outcomes: LogtoNotificationOutcome[] }> = {
  failures: { label: "Само неуспешни", outcomes: FAILURES },
  ...Object.fromEntries(
    (Object.keys(OUTCOME_LABELS) as LogtoNotificationOutcome[]).map((outcome) => [
      outcome,
      { label: OUTCOME_LABELS[outcome], outcomes: [outcome] },
    ]),
  ),
};
