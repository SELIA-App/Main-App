import {
  isStaff,
  type EventRepository,
  type EventTeamRepository,
  type Principal,
  type ScheduleAudience,
  type ScheduleEntry,
  type ScheduleEntryOwner,
} from "../../core";
import { generateExcelWorkbook } from "../export/excel-generator";
import type { ExportDefinition } from "../export/export-definition";
import { ScheduleAccessDeniedError, ScheduleEventNotFoundError } from "./errors";
import { trimTime, dayLabel, compareSlots } from "./projection";
import { loadScheduleSnapshot, type ScheduleSnapshotSource } from "./snapshot";
import { personNameMap, type NameDirectory } from "../shared/personNames";
import { seesScheduleNotes } from "./scheduleFns";

/**
 * The Excel export of the whole Schedule for the event's Staff: every entry,
 * hidden and withdrawn ones included, one row each, by date and time. Every
 * cell is a string, so nothing is read back as a number or a formula.
 */

export interface ScheduleExportDependencies extends ScheduleSnapshotSource {
  eventRepository: EventRepository;
  participantDirectory: NameDirectory;
  eventTeamRepository: Pick<EventTeamRepository, "listByEvent">;
}

export interface ScheduleExportRow {
  date: string;
  day: string;
  start: string;
  end: string;
  title: string;
  location: string;
  audiences: string;
  description: string;
  links: string;
  notes: string;
  owners: string;
  hidden: string;
  withdrawn: string;
}

const YES = "Да";
const NO = "Не";

export const scheduleExportDefinition: ExportDefinition<ScheduleExportRow> = {
  domain: "schedule",
  sheetName: "Програма",
  columns: [
    { id: "date", label: "Дата", group: "identity", getValue: (r) => r.date, width: 12 },
    { id: "day", label: "Ден", group: "identity", getValue: (r) => r.day, width: 10 },
    { id: "start", label: "Начало", group: "identity", getValue: (r) => r.start, width: 8 },
    { id: "end", label: "Край", group: "identity", getValue: (r) => r.end, width: 8 },
    { id: "title", label: "Събитие", group: "identity", getValue: (r) => r.title, width: 40 },
    { id: "location", label: "Място", group: "identity", getValue: (r) => r.location, width: 24 },
    { id: "audiences", label: "Групи", group: "identity", getValue: (r) => r.audiences, width: 24 },
    { id: "description", label: "Описание", group: "identity", getValue: (r) => r.description, width: 50 },
    { id: "links", label: "Линкове", group: "identity", getValue: (r) => r.links, width: 40 },
    { id: "notes", label: "Бележки", group: "identity", getValue: (r) => r.notes, width: 40 },
    { id: "owners", label: "Отговорници", group: "identity", getValue: (r) => r.owners, width: 40 },
    { id: "hidden", label: "Скрит", group: "identity", getValue: (r) => r.hidden, width: 10 },
    { id: "withdrawn", label: "Отпада", group: "identity", getValue: (r) => r.withdrawn, width: 10 },
  ],
};

/** The Bulgarian names of the audiences, as the SPA shows them. */
const AUDIENCE_LABELS: Record<ScheduleAudience, string> = {
  students: "Ученици",
  teachers: "Учители",
  parents: "Родители",
  chaperones: "Придружители",
  jury: "Жури",
  staff: "Екип",
};

/** "Ученици, Жури"; an entry with no audience is for everyone. */
function audienceText(audiences: ScheduleEntry["audiences"]): string {
  if (audiences.length === 0) return "Всички";
  return audiences.map((a) => AUDIENCE_LABELS[a]).join(", ");
}

/**
 * Builds the workbook of the event's Schedule; 403 for anyone who is not
 * Staff. The notes column is only for those who see the notes.
 */
export async function exportScheduleFn(
  payload: { eventId: string; principal: Principal },
  dependencies: ScheduleExportDependencies,
): Promise<{ buffer: Uint8Array; filename: string; rowCount: number }> {
  if (!isStaff(payload.principal)) throw new ScheduleAccessDeniedError();
  const event = await dependencies.eventRepository.get(payload.eventId);
  if (!event) throw new ScheduleEventNotFoundError();

  const snapshot = await loadScheduleSnapshot(event.id, dependencies);
  const locationNames = new Map(snapshot.locations.map((l) => [l.id, l.name]));
  const entriesById = new Map(snapshot.entries.map((e) => [e.id, e]));
  const ownersByEntry = new Map<string, ScheduleEntryOwner[]>();
  for (const owner of snapshot.owners) {
    if (!entriesById.has(owner.entryId)) continue;
    ownersByEntry.set(owner.entryId, [
      ...(ownersByEntry.get(owner.entryId) ?? []),
      owner,
    ]);
  }
  const names =
    snapshot.owners.length > 0
      ? await personNameMap(
          dependencies.participantDirectory,
          snapshot.owners.map((owner) => owner.ownerSubject),
        )
      : new Map<string, string | null>();

  const sorted = [...snapshot.entries].sort(
    (a, b) => a.date.localeCompare(b.date) || compareSlots(a, b),
  );
  const rows: ScheduleExportRow[] = sorted.map((entry) => ({
    date: entry.date,
    day: dayLabel(event, entry.date) ?? "",
    start: trimTime(entry.startTime) ?? "",
    end: trimTime(entry.endTime) ?? "",
    title: entry.title,
    location: entry.locationId ? (locationNames.get(entry.locationId) ?? "") : "",
    audiences: audienceText(entry.audiences),
    description: entry.description,
    links: entry.links.join("\n"),
    notes: entry.notes,
    owners: (ownersByEntry.get(entry.id) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((owner) => {
        const name = names.get(owner.ownerSubject) ?? owner.ownerSubject;
        return owner.task ? `${name} — ${owner.task}` : name;
      })
      .join("; "),
    hidden: entry.hidden ? YES : NO,
    withdrawn: entry.withdrawnAt ? YES : NO,
  }));

  const notes = await seesScheduleNotes(payload.principal, event.id, dependencies);
  const definition = notes
    ? scheduleExportDefinition
    : {
        ...scheduleExportDefinition,
        columns: scheduleExportDefinition.columns.filter((c) => c.id !== "notes"),
      };
  const buffer = await generateExcelWorkbook(definition, rows);
  return {
    buffer,
    filename: `programa-${event.slug || event.id}.xlsx`,
    rowCount: rows.length,
  };
}
