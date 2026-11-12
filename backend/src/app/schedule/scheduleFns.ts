import {
  isJuror,
  isStaff,
  principalHasScopes,
  type Clock,
  type EventRepository,
  type EventTeamRepository,
  type Principal,
  type Schedule,
  type ScheduleCache,
  type ScheduleEntryChangeRepository,
  type ScheduleEntryOwnerRepository,
  type ScheduleEntryRepository,
  type ScheduleLocationRepository,
  type ScheduleRepository,
  type ScheduleView,
  type UpdateScheduleBody,
} from "../../core";
import {
  ScheduleAccessDeniedError,
  ScheduleEventNotFoundError,
} from "./errors";
import { projectSchedule, type ScheduleReader } from "./projection";
import { loadScheduleSnapshot } from "./snapshot";
import { personNameMap, type NameDirectory } from "../shared/personNames";
import { teamSubjects } from "../team/teamFns";

export interface ScheduleDependencies {
  eventRepository: EventRepository;
  scheduleRepository: ScheduleRepository;
  scheduleLocationRepository: ScheduleLocationRepository;
  scheduleEntryRepository: ScheduleEntryRepository;
  scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
  scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
  /** Names of Owners and writers (cached by the directory). */
  participantDirectory: NameDirectory;
  /** Owners are chosen from the event's team. */
  eventTeamRepository: EventTeamRepository;
  /** The read side's cache of the stored Schedule; see `snapshot.ts`. */
  scheduleCache: ScheduleCache;
  clock: Clock;
}

/** The event's Schedule, created on first use; 404 if the event is gone. */
export async function ensureSchedule(
  eventId: string,
  dependencies: Pick<ScheduleDependencies, "eventRepository" | "scheduleRepository">,
): Promise<Schedule> {
  const event = await dependencies.eventRepository.get(eventId);
  if (!event) throw new ScheduleEventNotFoundError();
  return dependencies.scheduleRepository.ensureForEvent(eventId);
}

/** Whoever edits the Schedule, and the event's Team members, see the notes. */
export async function seesScheduleNotes(
  principal: Principal,
  eventId: string,
  dependencies: { eventTeamRepository: Pick<EventTeamRepository, "listByEvent"> },
): Promise<boolean> {
  if (principalHasScopes(principal, ["schedule:admin"])) return true;
  return (await teamSubjects(eventId, dependencies)).has(principal.subject);
}

/** Staff (any backoffice permission but only `scoring:jury`) or a juror may read. */
export async function readerOf(
  principal: Principal,
  eventId: string,
  dependencies: Pick<ScheduleDependencies, "eventTeamRepository">,
): Promise<ScheduleReader> {
  if (isStaff(principal)) {
    return {
      kind: "staff",
      canEdit: principalHasScopes(principal, ["schedule:admin"]),
      seesNotes: await seesScheduleNotes(principal, eventId, dependencies),
    };
  }
  // A juror sees their entries, hidden ones too, whether or not the Schedule is visible.
  if (isJuror(principal)) {
    return { kind: "audience", audiences: ["jury"], seesWhileNotVisible: true, seesHidden: true };
  }
  throw new ScheduleAccessDeniedError();
}

/**
 * The reader's projection of the event's Schedule. Opening it as Staff creates
 * the Schedule if it does not exist yet; a juror never creates one.
 */
export async function getScheduleFn(
  payload: { eventId: string; principal: Principal },
  dependencies: ScheduleDependencies,
): Promise<ScheduleView> {
  const reader = await readerOf(payload.principal, payload.eventId, dependencies);
  const event = await dependencies.eventRepository.get(payload.eventId);
  if (!event) throw new ScheduleEventNotFoundError();

  let snapshot = await loadScheduleSnapshot(event.id, dependencies);
  if (reader.kind === "staff" && !snapshot.schedule) {
    // Staff opening a fresh event create its Schedule, so the cached "none" is stale.
    await ensureSchedule(event.id, dependencies);
    dependencies.scheduleCache.invalidate(event.id);
    snapshot = await loadScheduleSnapshot(event.id, dependencies);
  }
  const { schedule, locations, entries, owners } = snapshot;
  const staffNames =
    reader.kind === "staff"
      ? await personNameMap(dependencies.participantDirectory, [
          ...owners.map((owner) => owner.ownerSubject),
          ...entries.map((entry) => entry.updatedBy),
        ])
      : undefined;

  return projectSchedule({
    event,
    schedule,
    locations,
    entries,
    owners,
    staffNames,
    reader,
    now: dependencies.clock.now(),
  });
}

/** Switch the Schedule's visible flag and/or the timeline lock. */
export async function updateScheduleFn(
  payload: { eventId: string; input: UpdateScheduleBody },
  dependencies: Pick<ScheduleDependencies, "eventRepository" | "scheduleRepository">,
): Promise<Schedule> {
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const updated = await dependencies.scheduleRepository.update(
    schedule.id,
    payload.input,
  );
  return updated ?? schedule;
}
