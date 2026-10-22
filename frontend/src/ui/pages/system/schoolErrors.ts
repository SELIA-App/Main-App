import { ApiError } from "@/infrastructure/http/apiClient";

/** Keep catalog write failures actionable without exposing raw API messages. */
export function schoolErrorMessage(
  error: unknown,
  action: "save" | "status",
): string {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return "Нямате права за управление на училищния справочник.";
    }
    if (error.status === 404) {
      return "Училището вече не съществува. Обновете списъка и опитайте отново.";
    }
    if (error.status === 409 && action === "save") {
      return "Друго училище вече използва този код по НЕИСПУО.";
    }
    if (error.status === 400) {
      return action === "save"
        ? "Проверете въведените данни и опитайте отново."
        : "Статусът на училището не бе променен.";
    }
  }

  return action === "save"
    ? "Училището не бе запазено. Опитайте отново."
    : "Статусът на училището не бе променен. Опитайте отново.";
}
