import {
  isStaff,
  type Principal,
  type ScheduleEntryChange,
  type ScheduleEntryHistoryItem,
} from "../../core";
import { ScheduleAccessDeniedError, ScheduleEntryNotFoundError } from "./errors";
import type { ScheduleDependencies } from "./scheduleFns";
import { personNameMap } from "../shared/personNames";

type HistoryValue = ScheduleEntryHistoryItem["changes"][number]["from"];

/** A stored value as the history shows it: text, a list of texts, or nothing. */
function asHistoryValue(value: unknown): HistoryValue {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(String);
  return String(value);
}

/** Owners as "Име — задача", named from the directory. */
function ownerLines(
  value: unknown,
  names: ReadonlyMap<string, string | null>,
): string[] {
  const owners = Array.isArray(value)
    ? (value as { subject: string; task: string }[])
    : [];
  return owners.map((owner) => {
    const name = names.get(owner.subject) ?? "Непознат потребител";
    return owner.task ? `${name} — ${owner.task}` : name;
  });
}

function toHistoryItem(
  change: ScheduleEntryChange,
  names: ReadonlyMap<string, string | null>,
): ScheduleEntryHistoryItem {
  return {
    id: change.id,
    at: change.createdAt,
    actorSubject: change.actorSubject,
    actorName: names.get(change.actorSubject) ?? null,
    action: change.action,
    changes: change.changes.map(({ field, from, to }) =>
      field === "owners"
        ? { field, from: ownerLines(from, names), to: ownerLines(to, names) }
        : { field, from: asHistoryValue(from), to: asHistoryValue(to) },
    ),
  };
}

/**
 * Every write to an entry, newest first: who, when, what, and the fields it
 * changed. Staff only. Writes from before the history existed are not in it.
 */
export async function getEntryHistoryFn(
  payload: { eventId: string; entryId: string; principal: Principal },
  dependencies: Pick<
    ScheduleDependencies,
    | "scheduleRepository"
    | "scheduleEntryRepository"
    | "scheduleEntryChangeRepository"
    | "participantDirectory"
  >,
): Promise<ScheduleEntryHistoryItem[]> {
  if (!isStaff(payload.principal)) throw new ScheduleAccessDeniedError();
  const schedule = await dependencies.scheduleRepository.findByEvent(payload.eventId);
  const entry = schedule
    ? await dependencies.scheduleEntryRepository.get(payload.entryId)
    : null;
  if (!schedule || !entry || entry.scheduleId !== schedule.id) {
    throw new ScheduleEntryNotFoundError();
  }
  const changes =
    await dependencies.scheduleEntryChangeRepository.listByEntry(entry.id);
  const names = await personNameMap(dependencies.participantDirectory, [
    ...changes.map((change) => change.actorSubject),
    ...changes.flatMap((change) =>
      change.changes
        .filter(({ field }) => field === "owners")
        .flatMap(({ from, to }) => [from, to])
        .flatMap((value) =>
          Array.isArray(value)
            ? (value as { subject?: string }[]).map((owner) => owner.subject)
            : [],
        ),
    ),
  ]);
  return changes.reverse().map((change) => toHistoryItem(change, names));
}
