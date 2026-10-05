import { ApiError } from "@/infrastructure/http/apiClient";

/** Keep catalog write failures actionable without exposing raw API messages. */
export function hotelErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return "Нямате права за управление на справочника с хотели.";
    }
    if (error.status === 404) {
      return "Хотелът вече не съществува. Обновете списъка и опитайте отново.";
    }
    if (error.status === 409) {
      return "Вече има хотел с това име.";
    }
    if (error.status === 400) {
      return "Проверете въведените данни и опитайте отново.";
    }
  }

  return "Хотелът не бе запазен. Опитайте отново.";
}
