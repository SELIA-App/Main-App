import type {
  WorkDeclarationSignatureView,
  WorkDeclarationStatus,
} from "@/core/entities";

/** `2026-11-13` as `13.11.2026`; `—` when absent. */
export function formatCalendarDate(date: string | null | undefined): string {
  if (!date) return "—";
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

export const WORK_DECLARATION_STATUS_LABELS: Record<WorkDeclarationStatus, string> = {
  valid: "Валидна",
  expiring_soon: "Изтича скоро",
  expired: "Изтекла",
};

export const WORK_DECLARATION_STATUS_BADGES = {
  valid: "success",
  expiring_soon: "warning",
  expired: "destructive-outline",
} as const satisfies Record<WorkDeclarationStatus, string>;

/** „Безсрочна“, or the last day it is valid. */
export function validUntilLabel(validUntil: string | null): string {
  return validUntil === null ? "Безсрочна" : `до ${formatCalendarDate(validUntil)}`;
}

/** „365 дни“, „1 ден“, or „Безсрочна“ when it never expires. */
export function validityLabel(validityDays: number | null): string {
  if (validityDays === null) return "Безсрочна";
  return `${validityDays} ${validityDays === 1 ? "ден" : "дни"}`;
}

/** The earliest last day among the active signatures that expire; null if none does. */
export function nextExpiryOf(
  signatures: Pick<WorkDeclarationSignatureView, "active" | "validUntil">[],
): string | null {
  const dates = signatures
    .filter((s) => s.active && s.validUntil !== null)
    .map((s) => s.validUntil!)
    .sort();
  return dates[0] ?? null;
}
