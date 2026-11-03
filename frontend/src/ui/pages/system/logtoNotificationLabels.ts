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

/** The „Вид“ filter's options, each as the server-side filter it applies. */
export const KIND_FILTERS: Record<
  string,
  { label: string; filter: LogtoNotificationFilter }
> = {
  connector: { label: "Имейл и SMS", filter: { surface: "connector" } },
  email: { label: KIND_FILTER_LABELS.email, filter: { handler: ["email"] } },
  sms: { label: KIND_FILTER_LABELS.sms, filter: { handler: ["sms"] } },
  hook: { label: KIND_FILTER_LABELS.webhook, filter: { surface: "hook" } },
};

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
