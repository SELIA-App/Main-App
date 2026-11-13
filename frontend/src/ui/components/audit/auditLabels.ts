import type { AuditEntryDto, AuditModule } from "@/core/entities";

/**
 * Human-readable Bulgarian action labels for audit trail entries.
 * Keyed by `METHOD route-pattern` matching the route recorded by the audit middleware.
 */
export const ACTION_LABELS: Record<string, string> = {
  // --- Регистрации (Registrations) ---
  "POST /events/:eventId/registrations": "Нова регистрация",
  "PATCH /events/:eventId/registrations/me":
    "Промяна на регистрация от участник",
  "POST /events/:eventId/registrations/me/cancel":
    "Отказ на регистрация от участник",
  "DELETE /events/:eventId/registrations/me":
    "Отказ на регистрация от участник",
  "PATCH /registrations/:id": "Промяна на регистрация от администратор",
  "PATCH /registrations/:id/profile":
    "Корекция на лични данни от администратор",
  "POST /registrations/:id/cancel": "Отказ на регистрация от администратор",
  "PATCH /registrations/:id/status": "Промяна на статус на регистрация",
  "POST /events/:eventId/export/participants": "Експорт на участници в Excel",
  "POST /events/:eventId/export/participant-table":
    "Експорт на разширената таблица с участници в Excel",
  "POST /events/:eventId/protocols": "Експорт на протоколи в Excel",

  // --- Оперативно бюро и присъствие (Accommodation Ops) ---
  "POST /events/:eventId/participants": "Добавяне на участник",
  "POST /events/:eventId/participants/:registrationId/arrival":
    "Маркиране на присъствие",
  "POST /events/:eventId/participants/:registrationId/substitute":
    "Замяна на участник",
  "PUT /events/:eventId/participants/:registrationId/completion":
    "Довършване на регистрация",
  "POST /events/:eventId/participants/:registrationId/participations":
    "Добавяне на участие в категория",
  "DELETE /events/:eventId/participants/:registrationId/participations/:participationId":
    "Премахване на участие в категория",
  "POST /events/:eventId/participants/:registrationId/badge":
    "Издаване на бадж",
  "POST /events/:eventId/participants/:registrationId/boarding":
    "Качване в автобус",
  "PATCH /events/:eventId/participants/:registrationId/attendance-intent":
    "Потвърждение за присъствие",
  "PATCH /events/:eventId/participants/:registrationId/call-status":
    "Статус на телефонно обаждане",
  "PATCH /events/:eventId/participants/:registrationId/note":
    "Служебна бележка за участник",
  "PATCH /events/:eventId/participants/:registrationId/payment":
    "Отразяване на плащане",

  // --- Логистика, автобуси и настаняване (Accommodation & Transport) ---
  "PATCH /events/:eventId/participants/:registrationId/bus":
    "Разпределяне в автобус",
  "PATCH /events/:eventId/bus-assignments":
    "Разпределяне на участници в автобус",
  "POST /events/:eventId/boarding/not-boarded":
    "Отбелязване като некачени в автобус",
  "POST /events/:eventId/participants/:registrationId/not-coming":
    "Отбелязване „Няма да дойде“",
  "PATCH /events/:eventId/participants/:registrationId/logistics-call-status":
    "Статус на телефонно обаждане (логистика)",
  "PATCH /events/:eventId/participants/:registrationId/travel-group":
    "Промяна на група за пътуване",
  "POST /events/:eventId/accommodation/placement-runs":
    "Генериране на настаняване",
  "POST /events/:eventId/accommodation/placement-runs/:runId/commit":
    "Прилагане на настаняване",
  "POST /events/:eventId/accommodation/placement-runs/:runId/discard":
    "Отказване на настаняване",
  "PATCH /events/:eventId/accommodation/placements/:travelGroupId":
    "Преместване на група в друг хотел",
  "DELETE /events/:eventId/accommodation/placements/:travelGroupId":
    "Премахване на настаняването на група",
  "POST /events/:eventId/travel-groups/:travelGroupId/split":
    "Разделяне на група за пътуване",
  "PATCH /events/:eventId/travel-groups/:travelGroupId/note":
    "Коментар за група за пътуване",
  "POST /events/:eventId/hotels/copy-from/:sourceEventId":
    "Копиране на хотели от друго събитие",
  "POST /events/:eventId/hotels": "Добавяне на хотел към събитие",
  "PATCH /events/:eventId/hotels/:eventHotelId":
    "Редактиране на хотел за събитие",
  "DELETE /events/:eventId/hotels/:eventHotelId":
    "Премахване на хотел от събитие",
  "POST /hotels": "Създаване на хотел в каталога",
  "PATCH /hotels/:hotelId": "Редактиране на хотел в каталога",
  "POST /events/:eventId/buses": "Създаване на автобус",
  "PATCH /events/:eventId/buses/:busId": "Редактиране на автобус",
  "DELETE /events/:eventId/buses/:busId": "Изтриване на автобус",
  "PUT /events/:eventId/buses/:busId/escorts":
    "Промяна на придружителите на автобус",
  "POST /events/:eventId/transport-options": "Създаване на въпрос за транспорт",
  "PATCH /events/:eventId/transport-options/:groupId":
    "Редактиране на въпрос за транспорт",
  "DELETE /events/:eventId/transport-options/:groupId":
    "Изтриване на въпрос за транспорт",

  // --- Стаи (Rooms) ---
  "POST /events/:eventId/hotels/:eventHotelId/rooms": "Създаване на стая",
  "PATCH /rooms/:roomId": "Редактиране на стая",
  "DELETE /rooms/:roomId": "Изтриване на стая",
  "PUT /rooms/:roomId/occupants": "Настаняване на участници в стая",

  // --- Оценяване и жури (Scoring & Jury) ---
  "POST /registrations/:registrationId/scores": "Въвеждане на оценки от жури",
  "POST /registrations/:registrationId/scores/finish":
    "Приключване на оценяване от жури",
  "PUT /registrations/:registrationId/my-scores":
    "Корекция на собствена оценка от жури",
  "PUT /registrations/:registrationId/scores/jurors/:jurySubject":
    "Корекция на оценка от организатор",
  "POST /registrations/:registrationId/scoring/turn-in":
    "Отбелязване на предадена работа от жури",
  "POST /events/:eventId/scores/ingest": "Автоматично импортиране на оценки",
  "POST /events/:eventId/scores/import": "Вмъкване на автоматични точки",
  "POST /events/:eventId/categories/:categoryId/turn-in":
    "Отбелязване на категория като предадена",
  "POST /events/:eventId/phases": "Създаване на етап",
  "PATCH /phases/:id": "Редактиране на етап",
  "DELETE /phases/:id": "Изтриване на етап",
  "PUT /events/:eventId/current-phase": "Промяна на текущия етап",
  "POST /events/:eventId/criteria": "Създаване на критерий за оценяване",
  "PATCH /criteria/:id": "Редактиране на критерий за оценяване",
  "PUT /events/:eventId/categories/:categoryId/criteria": "Промяна на критериите за оценяване на категория",
  "DELETE /criteria/:id": "Изтриване на критерий за оценяване",
  "PUT /events/:eventId/scoring-config": "Настройка на правила за оценяване",
  "POST /judges": "Нов профил за жури",
  "POST /judges/import": "Добавяне на много членове на журито",
  // The single-assignment route before many could be made at once; kept for old entries.
  "POST /events/:eventId/jury": "Разпределяне на член на журито",
  "POST /events/:eventId/jury/assignments": "Разпределяне на журито",
  "DELETE /jury/:id": "Премахване на разпределение на жури",
  "POST /events/:eventId/scoring/copy-from/:sourceEventId":
    "Копиране на конфигурация за оценяване",
  "PATCH /registrations/:id/turn-in": "Промяна на предадена работа",
  "PATCH /registrations/:id/certificate": "Промяна на сертификат",
  "PUT /events/:eventId/categories/:categoryId/grouping":
    "Индивидуална или групова категория",
  "POST /events/:eventId/categories/:categoryId/participant-groups":
    "Създаване на група",
  "DELETE /participant-groups/:id": "Изтриване на група",
  "PATCH /registrations/:registrationId/participant-group":
    "Разпределяне на участник в група",

  // --- Програма (Schedule) ---
  "PATCH /events/:eventId/schedule": "Промяна на настройките на програмата",
  "POST /events/:eventId/schedule/entries": "Създаване на запис в програмата",
  "PATCH /events/:eventId/schedule/entries/:entryId":
    "Редактиране на запис в програмата",
  "POST /events/:eventId/schedule/entries/:entryId/move":
    "Преместване на запис в програмата",
  "POST /events/:eventId/schedule/entries/:entryId/hidden":
    "Скриване или показване на запис в програмата",
  "POST /events/:eventId/schedule/days/:date/hidden":
    "Скриване или показване на ден от програмата",
  "DELETE /events/:eventId/schedule/entries/:entryId":
    "Премахване на запис от програмата",
  "POST /events/:eventId/schedule/entries/:entryId/restore":
    "Връщане на премахнат запис в програмата",
  "DELETE /events/:eventId/schedule/entries/:entryId/purge":
    "Окончателно изтриване на запис от програмата",
  // Retired: Owners are now saved with the entry; kept for older log rows.
  "PUT /events/:eventId/schedule/entries/:entryId/owners":
    "Промяна на отговорниците на запис в програмата",
  "POST /events/:eventId/schedule/locations": "Създаване на място в програмата",
  "PATCH /events/:eventId/schedule/locations/:locationId":
    "Редактиране на място в програмата",
  "DELETE /events/:eventId/schedule/locations/:locationId":
    "Изтриване на място от програмата",
  "POST /events/:eventId/schedule/copy":
    "Копиране на записи и места от друго събитие",

  // --- Училища (Schools) ---
  "POST /schools": "Създаване на училище",
  "PATCH /schools/:id": "Редактиране на училище",

  // --- Потребители с роли ---
  "POST /accounts": "Нов профил",
  "PATCH /accounts/:subject/names": "Промяна на имената",
  "PATCH /accounts/:subject/roles": "Промяна на ролите",

  // --- Служебни декларации ---
  "POST /work-declarations": "Създаване на служебна декларация",
  "PATCH /work-declarations/:id": "Редактиране на служебна декларация",
  "DELETE /work-declarations/:id": "Изтриване на служебна декларация",
  "POST /work-declaration-signatures": "Отбелязване на подпис на служебна декларация",
  "PATCH /work-declaration-signatures/:id":
    "Промяна на датата на подпис на служебна декларация",
  "DELETE /work-declaration-signatures/:id":
    "Премахване на подпис на служебна декларация",

  // --- Събития, шаблони и категории (Events, Types, Categories) ---
  "POST /events": "Създаване на събитие",
  "PATCH /events/:id": "Редактиране на събитие",
  "DELETE /events/:id": "Изтриване на събитие",
  "POST /events/:eventId/team": "Добавяне в екипа",
  "POST /events/:eventId/team/accounts": "Нов профил в екипа",
  "DELETE /events/:eventId/team/:subject": "Махане от екипа",
  "PATCH /events/:eventId/team/:subject/roles": "Промяна на ролите",
  "POST /events/:eventId/categories": "Създаване на категория към събитие",
  "POST /event-types": "Създаване на тип събитие",
  "PATCH /event-types/:id": "Редактиране на тип събитие",
  "DELETE /event-types/:id": "Изтриване на тип събитие",
  "POST /event-types/:typeId/categories": "Създаване на шаблонна категория",
  "PATCH /categories/:id": "Редактиране на категория",
  "PUT /categories/:id/labels": "Промяна на етикетите на категория",
  "DELETE /categories/:id": "Изтриване на категория",
  "POST /categories/:categoryId/subcategories": "Създаване на възрастова група",
  "PATCH /subcategories/:id": "Редактиране на възрастова група",
  "DELETE /subcategories/:id": "Изтриване на възрастова група",

  // --- Потребителски профил (User Profile) ---
  "PATCH /me/profile": "Попълване на личните данни",
  "PUT /me/teacher-subject": "Промяна на учебния предмет",
};

/** The module filter's options and the History's Модул column. */
export const MODULE_LABELS: Record<AuditModule, string> = {
  events: "Събития",
  system: "Система",
  accommodation: "Настаняване",
  logistics: "Логистика",
  scoring: "Оценяване",
  schedule: "Програма",
  self_service: "Участници",
};

/**
 * The action filter's options: one per distinct label, carrying every
 * `METHOD route` key that shares it (the API matches any of them). Sorted by
 * label.
 */
export const ACTION_FILTER_OPTIONS: { label: string; actions: string[] }[] =
  Object.values(
    Object.entries(ACTION_LABELS).reduce<
      Record<string, { label: string; actions: string[] }>
    >((byLabel, [action, label]) => {
      (byLabel[label] ??= { label, actions: [] }).actions.push(action);
      return byLabel;
    }, {}),
  ).sort((a, b) => a.label.localeCompare(b.label, "bg"));

/**
 * Hide/show writes, named by what the body did ([hide, show]). The action
 * filter keeps the one „Скриване или показване…“ option for both.
 */
const HIDDEN_LABELS: Record<string, [string, string]> = {
  "POST /events/:eventId/schedule/entries/:entryId/hidden": [
    "Скриване на запис от програмата",
    "Показване на запис от програмата",
  ],
  "POST /events/:eventId/schedule/days/:date/hidden": [
    "Скриване на ден от програмата",
    "Показване на ден от програмата",
  ],
};

/**
 * Returns a human-friendly Bulgarian label for an audit entry.
 * Falls back to a clean Bulgarian method description instead of raw technical codes.
 */
export function actionLabel(entry: AuditEntryDto): string {
  const key = `${entry.method} ${entry.route}`;
  const hidden = (entry.body as { hidden?: unknown } | null)?.hidden;
  if (HIDDEN_LABELS[key] && typeof hidden === "boolean") {
    return HIDDEN_LABELS[key][hidden ? 0 : 1];
  }
  const archived = (entry.body as { archived?: unknown } | null)?.archived;
  if (key === "PATCH /work-declarations/:id" && typeof archived === "boolean") {
    return archived
      ? "Архивиране на служебна декларация"
      : "Връщане на служебна декларация от архива";
  }
  if (ACTION_LABELS[key]) {
    return ACTION_LABELS[key];
  }

  // Graceful fallback for unexpected or future routes
  return entry.method === "POST"
    ? "Създаване"
    : entry.method === "PATCH" || entry.method === "PUT"
      ? "Редакция"
      : entry.method === "DELETE"
        ? "Изтриване"
        : entry.method;
}
