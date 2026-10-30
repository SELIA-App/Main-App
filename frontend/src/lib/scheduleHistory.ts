import type {
  ScheduleAudience,
  ScheduleEntryChangeAction,
  ScheduleEntryChangeField,
  ScheduleEntryHistoryItem,
} from "@/core/entities";
// A relative value import, so `node --test` can load this file without the `@/` alias.
import { SCHEDULE_AUDIENCE_LABELS } from "../core/entities/schedule.ts";

/** What a write did, as the history names it. */
export const SCHEDULE_CHANGE_ACTION_LABELS: Record<ScheduleEntryChangeAction, string> = {
  created: "Създаден",
  copied: "Копиран от друго събитие",
  updated: "Редактиран",
  moved: "Преместен в графика",
  hidden: "Скрит",
  shown: "Показан",
  withdrawn: "Отменен (отпада)",
  restored: "Върнат",
  owners: "Отговорници",
};

export const SCHEDULE_CHANGE_FIELD_LABELS: Record<ScheduleEntryChangeField, string> = {
  date: "Дата",
  startTime: "Начало",
  endTime: "Край",
  title: "Заглавие",
  location: "Място",
  audiences: "За кого",
  description: "Описание",
  links: "Линкове",
  notes: "Бележки",
  owners: "Отговорници",
};

type Value = ScheduleEntryHistoryItem["changes"][number]["from"];

/** A value as the history shows it; „—“ for nothing. */
export function historyValue(field: ScheduleEntryChangeField, value: Value): string {
  if (field === "audiences") {
    const audiences = (value ?? []) as ScheduleAudience[];
    return audiences.length === 0
      ? "Всички"
      : audiences.map((a) => SCHEDULE_AUDIENCE_LABELS[a] ?? a).join(", ");
  }
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "—";
  if (!value) return "—";
  if (field === "date") {
    const [year, month, day] = value.split("-");
    return `${day}.${month}.${year}`;
  }
  return value;
}
