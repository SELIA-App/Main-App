import type {
  LogtoNotificationDto,
  LogtoNotificationOutcome,
} from "@/core/entities";

/** The kinds the page filters by. */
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

const EVENT_LABELS: Record<string, string> = {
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
export function eventLabel(event: string | null): string {
  if (event === null) return "—";
  return EVENT_LABELS[event] ?? event;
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

export function isFailure(outcome: LogtoNotificationOutcome): boolean {
  return outcome === "failed" || outcome === "rejected";
}
