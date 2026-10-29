import type {
  CreateScheduleEntryBody,
  MoveScheduleEntryBody,
  Schedule,
  ScheduleEntry,
  ScheduleEntryView,
  SetScheduleEntryOwnersBody,
  UpdateScheduleEntryBody,
} from "../../core";
import {
  InvalidScheduleLocationError,
  InvalidScheduleTimesError,
  ScheduleEntryConflictError,
  ScheduleEntryNotFoundError,
  ScheduleEntryNotWithdrawnError,
  ScheduleEntryWithdrawnError,
  ScheduleOwnerNotStaffError,
  ScheduleTimelineLockedError,
} from "./errors";
import { stampsOnShow, stampsOnVisibleChange } from "./marks";
import { ownerViewsByEntry, toEntryView, trimTime } from "./projection";
import { ensureSchedule, type ScheduleDependencies } from "./scheduleFns";
import { listScheduleStaffFn, staffNameMap } from "./staffFns";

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

/** Compares as the reader would see it (`HH:MM`, audiences as a set). */
function normalized(
  field: (typeof VISIBLE_FIELDS)[number],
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
  // The Logto lookup is needed only when some entry has Owners to name.
  const names =
    owners.length > 0
      ? await staffNameMap(dependencies.participantDirectory)
      : new Map<string, string | null>();
  return toEntryView(entry, {
    now: dependencies.clock.now(),
    staff: true,
    locationNames: new Map(location ? [[location.id, location.name]] : []),
    ownersByEntry: ownerViewsByEntry({ entries, owners, names }),
  });
}

export async function createEntryFn(
  payload: { eventId: string; input: CreateScheduleEntryBody },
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
  });
  return staffView(entry, dependencies);
}

/** Applies a patch, moving the marks only when something visible changed. */
async function applyPatch(
  loaded: { schedule: Schedule; entry: ScheduleEntry },
  patch: EntryPatch,
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { schedule, entry } = loaded;
  if (entry.withdrawnAt) throw new ScheduleEntryWithdrawnError();
  // Nothing to write: leave `updatedAt` alone so other editors are not bumped.
  if (Object.keys(patch).length === 0) return staffView(entry, dependencies);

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
  const updated = await dependencies.scheduleEntryRepository.update(entry.id, {
    ...patch,
    ...stamps,
  });
  return staffView(updated ?? entry, dependencies);
}

export async function updateEntryFn(
  payload: { eventId: string; entryId: string; input: UpdateScheduleEntryBody },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { expectedUpdatedAt, ...fields } = payload.input;
  const loaded = await loadEntry(
    payload.eventId,
    payload.entryId,
    expectedUpdatedAt,
    dependencies,
  );
  return applyPatch(loaded, definedOnly(fields) as EntryPatch, dependencies);
}

/** A drag in the timeline; refused while the timeline is locked. */
export async function moveEntryFn(
  payload: { eventId: string; entryId: string; input: MoveScheduleEntryBody },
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
  return applyPatch(loaded, { date, startTime, endTime }, dependencies);
}

/** Hides or shows one entry. Showing it makes it "ново" again. */
export async function setEntryHiddenFn(
  payload: {
    eventId: string;
    entryId: string;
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
  });
  return staffView(updated ?? entry, dependencies);
}

/** Hides or shows every live entry of one date. Returns how many changed. */
export async function setDayHiddenFn(
  payload: { eventId: string; date: string; hidden: boolean },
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
      ...(payload.hidden ? {} : stampsOnShow(now)),
    });
    updated += 1;
  }
  return { updated };
}

/** "Отпада": the entry stays, struck through, until its date has passed. */
export async function withdrawEntryFn(
  payload: { eventId: string; entryId: string; expectedUpdatedAt: Date },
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
  });
  return staffView(updated ?? entry, dependencies);
}

/** "Върни": undoes a withdrawal; people see it as a change if it is visible. */
export async function restoreEntryFn(
  payload: { eventId: string; entryId: string; expectedUpdatedAt: Date },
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
  });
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
 * Replaces the entry's Owners and their Tasks. This is not a visible change
 * (marks stay), but it does move `updatedAt`, so a stale editor gets a 409.
 */
export async function setEntryOwnersFn(
  payload: { eventId: string; entryId: string; input: SetScheduleEntryOwnersBody },
  dependencies: Dependencies,
): Promise<ScheduleEntryView> {
  const { entry } = await loadEntry(
    payload.eventId,
    payload.entryId,
    payload.input.expectedUpdatedAt,
    dependencies,
  );
  if (entry.withdrawnAt) throw new ScheduleEntryWithdrawnError();
  if (payload.input.owners.length > 0) {
    const staff = await listScheduleStaffFn({
      participantDirectory: dependencies.participantDirectory,
    });
    const staffIds = new Set(staff.map((member) => member.subject));
    if (payload.input.owners.some((owner) => !staffIds.has(owner.subject))) {
      throw new ScheduleOwnerNotStaffError();
    }
  }
  await dependencies.scheduleEntryOwnerRepository.replaceForEntry(
    entry.id,
    payload.input.owners,
  );
  const touched = await dependencies.scheduleEntryRepository.update(entry.id, {});
  return staffView(touched ?? entry, dependencies);
}
