import type {
  CreateScheduleEntryBody,
  MoveScheduleEntryBody,
  Schedule,
  ScheduleEntry,
  ScheduleEntryChangeAction,
  ScheduleEntryFieldChange,
  ScheduleEntryView,
  ScheduleOwnersInput,
  UpdateScheduleEntryBody,
} from "../../core";
import {
  InvalidScheduleLocationError,
  InvalidScheduleTimesError,
  ScheduleEntryConflictError,
  ScheduleEntryNotFoundError,
  ScheduleEntryNotWithdrawnError,
  ScheduleEntryWithdrawnError,
  ScheduleOwnerNotInTeamError,
  ScheduleTimelineLockedError,
} from "./errors";
import { stampsOnDayShow, stampsOnShow, stampsOnVisibleChange } from "./marks";
import { ownerViewsByEntry, toEntryView, trimTime } from "./projection";
import { ensureSchedule, type ScheduleDependencies } from "./scheduleFns";
import { teamSubjects } from "../team/teamFns";
import { personNameMap } from "../shared/personNames";

/**
 * Entry writes. Every write to an existing entry carries the `updatedAt` the
 * client last saw and is refused with a 409 if the entry has moved on. Run
 * each of these through `unitOfWork.run(..., { isolationLevel: "serializable" })`
 * so the read-check-write is atomic.
 */

/** Writes never read the cache (the HTTP layer clears it after the write). */
type Dependencies = Omit<ScheduleDependencies, "scheduleCache">;

/** The fields people can see; changing one moves the entry's marks. */
const VISIBLE_FIELDS = [
  "date",
  "startTime",
  "endTime",
  "title",
  "locationId",
  "audiences",
  "description",
  "links",
] as const satisfies readonly (keyof ScheduleEntry)[];

type EntryPatch = Partial<
  Pick<ScheduleEntry, (typeof VISIBLE_FIELDS)[number] | "notes">
>;

/** Every field a patch can change, in the order the history lists them. */
const PATCH_FIELDS = [...VISIBLE_FIELDS, "notes"] as const;

/** Compares as the reader would see it (`HH:MM`, audiences as a set). */
function normalized(
  field: (typeof PATCH_FIELDS)[number],
  value: unknown,
): string {
  if (field === "startTime" || field === "endTime") {
    return String(trimTime(value as string | null));
  }
  if (field === "audiences") return JSON.stringify([...(value as string[])].sort());
  return JSON.stringify(value);
}

function visibleFieldChanged(entry: ScheduleEntry, patch: EntryPatch): boolean {
  return VISIBLE_FIELDS.some(
    (field) =>
      field in patch &&
      normalized(field, patch[field]) !== normalized(field, entry[field]),
  );
}

/**
 * The fields a patch really changes, before and after, for the history. The
 * Location is recorded by name, so a later rename or delete does not lose it.
 */
async function fieldChanges(
  entry: ScheduleEntry,
  patch: EntryPatch,
  dependencies: Dependencies,
): Promise<ScheduleEntryFieldChange[]> {
  const locationName = async (locationId: string | null | undefined) =>
    locationId
      ? ((await dependencies.scheduleLocationRepository.get(locationId))?.name ?? null)
      : null;
  const changes: ScheduleEntryFieldChange[] = [];
  for (const field of PATCH_FIELDS) {
    if (!(field in patch)) continue;
    if (normalized(field, patch[field]) === normalized(field, entry[field])) continue;
    if (field === "locationId") {
      changes.push({
        field: "location",
        from: await locationName(entry.locationId),
        to: await locationName(patch.locationId),
      });
    } else if (field === "startTime" || field === "endTime") {
      changes.push({
        field,
        from: trimTime(entry[field]),
        to: trimTime(patch[field] ?? null),
      });
    } else {
      changes.push({ field, from: entry[field], to: patch[field] });
    }
  }
  return changes;
}

/** Adds a write to the entry's history. */
function recordChange(
  entryId: string,
  actor: string,
  action: ScheduleEntryChangeAction,
  dependencies: Dependencies,
  changes: ScheduleEntryFieldChange[] = [],
): Promise<void> {
  return dependencies.scheduleEntryChangeRepository.record({
    entryId,
    actorSubject: actor,
    action,
    changes,
  });
}

/** Drops keys the client left out (`undefined`); `null` clears a field. */
function definedOnly<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

async function loadEntry(
  eventId: string,
  entryId: string,
  expectedUpdatedAt: Date,
  dependencies: Dependencies,
): Promise<{ schedule: Schedule; entry: ScheduleEntry }> {
  const schedule = await dependencies.scheduleRepository.findByEvent(eventId);
  const entry = schedule
    ? await dependencies.scheduleEntryRepository.get(entryId)
    : null;
  if (!schedule || !entry || entry.scheduleId !== schedule.id) {
    throw new ScheduleEntryNotFoundError();
  }
  if (entry.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
    throw new ScheduleEntryConflictError();
  }
  return { schedule, entry };
}

async function assertLocationBelongs(
  locationId: string | null | undefined,
  schedule: Schedule,
  dependencies: Dependencies,
): Promise<void> {
  if (!locationId) return;
  const location = await dependencies.scheduleLocationRepository.get(locationId);
  if (!location || location.scheduleId !== schedule.id) {
    throw new InvalidScheduleLocationError();
  }
}

/**
 * The entry as Staff see it: location name, Owners with names, and overlaps.
 * Overlaps need the whole Schedule, so this reads it (the entry as just written
 * replaces its stored row).
 */
async function staffView(
  entry: ScheduleEntry,
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const [location, schedule] = await Promise.all([
    entry.locationId
      ? dependencies.scheduleLocationRepository.get(entry.locationId)
      : null,
    dependencies.scheduleEntryRepository.listBySchedule(entry.scheduleId),
  ]);
  const entries = [
    ...schedule.filter((row) => row.id !== entry.id),
    entry,
  ];
  const owners = await dependencies.scheduleEntryOwnerRepository.listByEntries(
    entries.map((row) => row.id),
  );
  // Names the Owners and whoever wrote the entry last.
  const names = await personNameMap(dependencies.participantDirectory, [
    ...owners.map((owner) => owner.ownerSubject),
    entry.updatedBy,
  ]);
  return toEntryView(entry, {
    now: dependencies.clock.now(),
    staff: true,
    notes: true,
    locationNames: new Map(location ? [[location.id, location.name]] : []),
    ownersByEntry: ownerViewsByEntry({ entries, owners, names }),
    staffNames: names,
  });
}

export async function createEntryFn(
  payload: { eventId: string; actor: string; input: CreateScheduleEntryBody },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const { input } = payload;
  await assertLocationBelongs(input.locationId, schedule, dependencies);

  const now = dependencies.clock.now();
  const entry = await dependencies.scheduleEntryRepository.create({
    scheduleId: schedule.id,
    date: input.date,
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    title: input.title,
    locationId: input.locationId ?? null,
    audiences: input.audiences,
    description: input.description,
    notes: input.notes,
    links: input.links,
    hidden: input.hidden,
    // Created visible: "ново" from now. Created hidden: no marks until shown.
    shownAt: input.hidden ? null : now,
    changedAt: input.hidden ? null : now,
    withdrawnAt: null,
    updatedBy: payload.actor,
  });
  await recordChange(entry.id, payload.actor, "created", dependencies);
  const withOwners = await replaceOwners(
    entry,
    input.owners,
    { eventId: payload.eventId, actor: payload.actor },
    dependencies,
  );
  return staffView(withOwners, dependencies);
}

/** Applies a patch, moving the marks only when something visible changed. */
async function applyPatch(
  loaded: { schedule: Schedule; entry: ScheduleEntry },
  patch: EntryPatch,
  write: { actor: string; action: "updated" | "moved" },
  dependencies: Dependencies,
): Promise<ScheduleEntry> {
  const { schedule, entry } = loaded;
  if (entry.withdrawnAt) throw new ScheduleEntryWithdrawnError();
  // Nothing to write: leave `updatedAt` alone so other editors are not bumped.
  if (Object.keys(patch).length === 0) return entry;

  const startTime =
    "startTime" in patch ? (patch.startTime ?? null) : trimTime(entry.startTime);
  const endTime =
    "endTime" in patch ? (patch.endTime ?? null) : trimTime(entry.endTime);
  if (endTime !== null && (startTime === null || endTime <= startTime)) {
    throw new InvalidScheduleTimesError();
  }
  if ("locationId" in patch) {
    await assertLocationBelongs(patch.locationId, schedule, dependencies);
  }

  const changed = visibleFieldChanged(entry, patch);
  const stamps =
    changed && !entry.hidden
      ? stampsOnVisibleChange(entry, dependencies.clock.now())
      : {};
  const changes = await fieldChanges(entry, patch, dependencies);
  const updated = await dependencies.scheduleEntryRepository.update(entry.id, {
    ...patch,
    ...stamps,
    updatedBy: write.actor,
  });
  if (changes.length > 0) {
    await recordChange(entry.id, write.actor, write.action, dependencies, changes);
  }
  return updated ?? entry;
}

export async function updateEntryFn(
  payload: {
    eventId: string;
    entryId: string;
    actor: string;
    input: UpdateScheduleEntryBody;
  },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { expectedUpdatedAt, owners, ...fields } = payload.input;
  const loaded = await loadEntry(
    payload.eventId,
    payload.entryId,
    expectedUpdatedAt,
    dependencies,
  );
  const patched = await applyPatch(
    loaded,
    definedOnly(fields) as EntryPatch,
    { actor: payload.actor, action: "updated" },
    dependencies,
  );
  const entry = owners
    ? await replaceOwners(
        patched,
        owners,
        { eventId: payload.eventId, actor: payload.actor },
        dependencies,
      )
    : patched;
  return staffView(entry, dependencies);
}

/** A drag in the timeline; refused while the timeline is locked. */
export async function moveEntryFn(
  payload: {
    eventId: string;
    entryId: string;
    actor: string;
    input: MoveScheduleEntryBody;
  },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { expectedUpdatedAt, date, startTime, endTime } = payload.input;
  const loaded = await loadEntry(
    payload.eventId,
    payload.entryId,
    expectedUpdatedAt,
    dependencies,
  );
  if (loaded.schedule.timelineLocked) throw new ScheduleTimelineLockedError();
  const moved = await applyPatch(
    loaded,
    { date, startTime, endTime },
    { actor: payload.actor, action: "moved" },
    dependencies,
  );
  return staffView(moved, dependencies);
}

/** Hides or shows one entry. Showing it makes it "ново" again. */
export async function setEntryHiddenFn(
  payload: {
    eventId: string;
    entryId: string;
    actor: string;
    hidden: boolean;
    expectedUpdatedAt: Date;
  },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { entry } = await loadEntry(
    payload.eventId,
    payload.entryId,
    payload.expectedUpdatedAt,
    dependencies,
  );
  if (entry.hidden === payload.hidden) return staffView(entry, dependencies);
  const updated = await dependencies.scheduleEntryRepository.update(entry.id, {
    hidden: payload.hidden,
    ...(payload.hidden ? {} : stampsOnShow(dependencies.clock.now())),
    updatedBy: payload.actor,
  });
  await recordChange(
    entry.id,
    payload.actor,
    payload.hidden ? "hidden" : "shown",
    dependencies,
  );
  return staffView(updated ?? entry, dependencies);
}

/**
 * Hides or shows every live entry of one date, without "ново" marks. Returns
 * how many changed.
 */
export async function setDayHiddenFn(
  payload: { eventId: string; date: string; actor: string; hidden: boolean },
  dependencies: Dependencies,
): Promise<{ updated: number }> {
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const entries = await dependencies.scheduleEntryRepository.listByDate(
    schedule.id,
    payload.date,
  );
  const now = dependencies.clock.now();
  let updated = 0;
  for (const entry of entries) {
    if (entry.withdrawnAt || entry.hidden === payload.hidden) continue;
    await dependencies.scheduleEntryRepository.update(entry.id, {
      hidden: payload.hidden,
      ...(payload.hidden ? {} : stampsOnDayShow(entry, now)),
      updatedBy: payload.actor,
    });
    await recordChange(
      entry.id,
      payload.actor,
      payload.hidden ? "hidden" : "shown",
      dependencies,
    );
    updated += 1;
  }
  return { updated };
}

/** "Отпада": the entry stays, struck through, until its date has passed. */
export async function withdrawEntryFn(
  payload: {
    eventId: string;
    entryId: string;
    actor: string;
    expectedUpdatedAt: Date;
  },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { entry } = await loadEntry(
    payload.eventId,
    payload.entryId,
    payload.expectedUpdatedAt,
    dependencies,
  );
  if (entry.withdrawnAt) return staffView(entry, dependencies);
  const updated = await dependencies.scheduleEntryRepository.update(entry.id, {
    withdrawnAt: dependencies.clock.now(),
    updatedBy: payload.actor,
  });
  await recordChange(entry.id, payload.actor, "withdrawn", dependencies);
  return staffView(updated ?? entry, dependencies);
}

/** "Върни": undoes a withdrawal; people see it as a change if it is visible. */
export async function restoreEntryFn(
  payload: {
    eventId: string;
    entryId: string;
    actor: string;
    expectedUpdatedAt: Date;
  },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { entry } = await loadEntry(
    payload.eventId,
    payload.entryId,
    payload.expectedUpdatedAt,
    dependencies,
  );
  if (!entry.withdrawnAt) throw new ScheduleEntryNotWithdrawnError();
  const updated = await dependencies.scheduleEntryRepository.update(entry.id, {
    withdrawnAt: null,
    ...(entry.hidden
      ? {}
      : stampsOnVisibleChange(entry, dependencies.clock.now())),
    updatedBy: payload.actor,
  });
  await recordChange(entry.id, payload.actor, "restored", dependencies);
  return staffView(updated ?? entry, dependencies);
}

/** "Махни окончателно": deletes the row; only a withdrawn entry can go. */
export async function purgeEntryFn(
  payload: { eventId: string; entryId: string; expectedUpdatedAt: Date },
  dependencies: Dependencies,
): Promise<void> {
  const { entry } = await loadEntry(
    payload.eventId,
    payload.entryId,
    payload.expectedUpdatedAt,
    dependencies,
  );
  if (!entry.withdrawnAt) throw new ScheduleEntryNotWithdrawnError();
  await dependencies.scheduleEntryRepository.delete(entry.id);
}

/**
 * Replaces the entry's Owners and their Tasks, as part of saving the entry.
 * Someone newly made an Owner must be on the event's team; an Owner who has
 * since left the team may stay. Not a visible change (marks stay), but it
 * moves `updatedAt` when the Owners differ, so a stale editor gets a 409.
 */
async function replaceOwners(
  entry: ScheduleEntry,
  owners: ScheduleOwnersInput,
  write: { eventId: string; actor: string },
  dependencies: Dependencies,
): Promise<ScheduleEntry> {
  const before = (
    await dependencies.scheduleEntryOwnerRepository.listByEntries([entry.id])
  ).map((owner) => ({ subject: owner.ownerSubject, task: owner.task }));
  const after = owners.map(({ subject, task }) => ({ subject, task }));
  if (JSON.stringify(before) === JSON.stringify(after)) return entry;

  const kept = new Set(before.map((owner) => owner.subject));
  const added = after.filter((owner) => !kept.has(owner.subject));
  if (added.length > 0) {
    const team = await teamSubjects(write.eventId, dependencies);
    if (added.some((owner) => !team.has(owner.subject))) {
      throw new ScheduleOwnerNotInTeamError();
    }
  }
  await dependencies.scheduleEntryOwnerRepository.replaceForEntry(entry.id, after);
  const touched = await dependencies.scheduleEntryRepository.update(entry.id, {
    updatedBy: write.actor,
  });
  await recordChange(entry.id, write.actor, "owners", dependencies, [
    { field: "owners", from: before, to: after },
  ]);
  return touched ?? entry;
}
