import { createHash } from "node:crypto";
import {
  DomainError,
  type EventHotelRepository,
  type GroupPlacement,
  type GroupPlacementRepository,
  type HotelRepository,
  type Registration,
  type RegistrationRepository,
  type Room,
  type RoomAssignment,
  type RoomAssignmentRepository,
  type RoomRepository,
  type School,
  type SchoolRepository,
  type TravelGroup,
  type TravelGroupOverrideRepository,
  type TravelGroupRepository,
} from "../../core";
import {
  registrationsNeedingSingletonGroup,
  resolveGroupMembership,
  type GroupableRegistration,
  type GroupIndex,
} from "./resolveGroupMembership";

/** Raised when a caller references a travel group that isn't in this event. */
export class TravelGroupNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Групата за пътуване не е намерена") {
    super(message);
  }
}

/** Raised when a registration isn't part of the event being operated on. */
export class RegistrationNotInEventError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Регистрацията не е намерена в това състезание") {
    super(message);
  }
}

/** A split naming people who aren't in the group being split. */
export class NotGroupMembersError extends DomainError {
  readonly status = 400 as const;
  constructor(
    message = "Избраните участници не са членове на тази група",
  ) {
    super(message);
  }
}

/** Splitting into a hotel that isn't part of this event. */
export class SplitHotelNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Хотелът не е добавен към това състезание") {
    super(message);
  }
}

/**
 * A subgroup: split off a school or singleton group by hand. It has neither a
 * school nor an owner, so nobody is derived into it — its members are exactly
 * the registrations with an override pointing at it, and it is deleted once
 * the last of them leaves.
 */
export function isSubgroup(group: TravelGroup): boolean {
  return group.schoolId === null && group.ownerRegistrationId === null;
}

interface GroupDeps {
  registrationRepository: RegistrationRepository;
  schoolRepository: SchoolRepository;
  travelGroupRepository: TravelGroupRepository;
  travelGroupOverrideRepository: TravelGroupOverrideRepository;
}

/** A group with its derived membership — the module's central read model. */
export interface TravelGroupWithMembers {
  group: TravelGroup;
  members: Registration[];
}

/**
 * The display label for a school's group, matching what the legacy UI showed:
 * "125. СУ „Боян Пенев" - София".
 */
function schoolGroupName(school: School): string {
  const label = school.shortName?.trim() || school.fullName;
  return `${label} - ${school.settlement}`;
}

/**
 * A singleton group's label. Deliberately the participant's **code**, not their
 * name: names live in Logto and must not be copied into this database. Views
 * substitute the real name after enriching from the directory.
 */
function singletonGroupName(registration: Registration): string {
  return `Без училище (${registration.code})`;
}

function toGroupable(registration: Registration): GroupableRegistration {
  return {
    id: registration.id,
    logtoSubject: registration.logtoSubject,
    schoolId: registration.schoolId,
    guardianSubject: registration.guardianSubject,
  };
}

/** Cancelled registrations don't travel, so they aren't grouped or placed. */
function isActive(registration: Registration): boolean {
  return registration.status !== "cancelled_by_participant" && registration.status !== "cancelled_by_admin";
}

/**
 * Materialises the group rows an event needs: one per school that has
 * registrations, plus a singleton for anyone with no school and no guardian to
 * attach to. Idempotent — safe to call before every read and every run, which is
 * how group rows stay in step with late registrations.
 *
 * Only group *rows* are created; membership stays derived.
 */
export async function syncTravelGroupsFn(
  payload: { eventId: string },
  dependencies: GroupDeps,
): Promise<{ groups: TravelGroup[]; created: number }> {
  const { eventId } = payload;
  const registrations = (
    await dependencies.registrationRepository.listByEvent(eventId)
  ).filter(isActive);

  const overrides =
    await dependencies.travelGroupOverrideRepository.listByRegistrations(
      registrations.map((row) => row.id),
    );
  const byOverride = new Map(
    overrides.map((row) => [row.registrationId, row.travelGroupId]),
  );

  const existing = await dependencies.travelGroupRepository.listByEvent(eventId);
  const bySchool = new Map(
    existing
      .filter((group) => group.schoolId !== null)
      .map((group) => [group.schoolId as string, group.id]),
  );
  const byOwner = new Map(
    existing
      .filter((group) => group.ownerRegistrationId !== null)
      .map((group) => [group.ownerRegistrationId as string, group.id]),
  );

  let created = 0;

  // One group per school present in this event's registrations.
  const schoolIds = [
    ...new Set(
      registrations
        .map((row) => row.schoolId)
        .filter((id): id is string => id !== null),
    ),
  ].sort();

  for (const schoolId of schoolIds) {
    if (bySchool.has(schoolId)) continue;
    const school = await dependencies.schoolRepository.get(schoolId);
    // A school that vanished from the catalog still gets a group, labelled by id
    // rather than failing the whole sync.
    const name = school ? schoolGroupName(school) : `Училище ${schoolId}`;
    const group = await dependencies.travelGroupRepository.ensureForSchool({
      eventId,
      schoolId,
      name,
    });
    bySchool.set(schoolId, group.id);
    created += 1;
  }

  // Singletons for the school-less who can't inherit a group.
  const needSingleton = registrationsNeedingSingletonGroup(
    registrations.map(toGroupable),
    { bySchool, byOverride },
  );
  const registrationById = new Map(registrations.map((row) => [row.id, row]));

  for (const candidate of needSingleton) {
    if (byOwner.has(candidate.id)) continue;
    const registration = registrationById.get(candidate.id) as Registration;
    const group = await dependencies.travelGroupRepository.ensureForOwner({
      eventId,
      ownerRegistrationId: candidate.id,
      name: singletonGroupName(registration),
    });
    byOwner.set(candidate.id, group.id);
    created += 1;
  }

  // Subgroups nobody points at any more (everyone returned to their group, or
  // cancelled) are deleted, so empty subgroups never linger on the board.
  const overriddenGroupIds = new Set(byOverride.values());
  for (const group of existing) {
    if (isSubgroup(group) && !overriddenGroupIds.has(group.id)) {
      await dependencies.travelGroupRepository.delete(group.id);
    }
  }

  const groups = await dependencies.travelGroupRepository.listByEvent(eventId);
  return { groups, created };
}

/** registrationId → travelGroupId, from rows already read. */
function membershipOf(
  registrations: Registration[],
  groups: TravelGroup[],
  overrides: { registrationId: string; travelGroupId: string }[],
): Map<string, string> {
  const index: GroupIndex = {
    bySchool: new Map(
      groups
        .filter((group) => group.schoolId !== null)
        .map((group) => [group.schoolId as string, group.id]),
    ),
    byOwner: new Map(
      groups
        .filter((group) => group.ownerRegistrationId !== null)
        .map((group) => [group.ownerRegistrationId as string, group.id]),
    ),
    byOverride: new Map(
      overrides.map((row) => [row.registrationId, row.travelGroupId]),
    ),
  };
  return resolveGroupMembership(registrations.map(toGroupable), index);
}

/**
 * A short fingerprint of who is in which group, and of each group's name and
 * note, for the desks' polls. Membership is derived and returning someone to
 * their own group deletes the override, so no row's timestamp can say it
 * changed; a desk compares this between polls instead. Read-only, unlike
 * {@link listTravelGroupsFn}: a poll must not sync.
 */
export async function travelGroupsVersionOf(
  eventId: string,
  registrations: Registration[],
  dependencies: {
    travelGroupRepository: Pick<TravelGroupRepository, "listByEvent">;
    travelGroupOverrideRepository: Pick<
      TravelGroupOverrideRepository,
      "listByRegistrations"
    >;
  },
): Promise<string> {
  const active = registrations.filter(isActive);
  const [groups, overrides] = await Promise.all([
    dependencies.travelGroupRepository.listByEvent(eventId),
    dependencies.travelGroupOverrideRepository.listByRegistrations(
      active.map((row) => row.id),
    ),
  ]);
  const membership = membershipOf(active, groups, overrides);
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const lines = active
    .map((registration) => {
      const group = groupById.get(membership.get(registration.id) ?? "");
      return JSON.stringify([
        registration.id,
        group?.id ?? null,
        group?.name ?? null,
        group?.note ?? null,
      ]);
    })
    .sort();
  return createHash("sha256").update(lines.join("\n")).digest("base64url");
}

/**
 * The event's groups with their derived members. Runs `syncTravelGroupsFn` first
 * so a group that appeared since the last run is never missing from a view.
 */
export async function listTravelGroupsFn(
  payload: { eventId: string },
  dependencies: GroupDeps,
): Promise<TravelGroupWithMembers[]> {
  const { eventId } = payload;
  const { groups } = await syncTravelGroupsFn({ eventId }, dependencies);

  const registrations = (
    await dependencies.registrationRepository.listByEvent(eventId)
  ).filter(isActive);

  const overrides =
    await dependencies.travelGroupOverrideRepository.listByRegistrations(
      registrations.map((row) => row.id),
    );

  const membership = membershipOf(registrations, groups, overrides);

  const membersByGroup = new Map<string, Registration[]>(
    groups.map((group) => [group.id, []]),
  );
  for (const registration of registrations) {
    const groupId = membership.get(registration.id);
    if (!groupId) continue;
    membersByGroup.get(groupId)?.push(registration);
  }

  return groups.map((group) => ({
    group,
    members: (membersByGroup.get(group.id) ?? []).sort((a, b) =>
      a.code.localeCompare(b.code),
    ),
  }));
}

interface RoomDeps {
  groupPlacementRepository: GroupPlacementRepository;
  roomRepository: RoomRepository;
  roomAssignmentRepository: RoomAssignmentRepository;
}

/**
 * Frees the room of each given registration whose (new) group isn't staying in
 * that room's hotel — after a person changes group, a room in their old hotel
 * is no longer theirs to keep. A room in the same hotel is kept.
 */
async function releaseRoomsOutsideGroupHotel(
  eventId: string,
  registrationIds: string[],
  dependencies: GroupDeps & RoomDeps,
): Promise<void> {
  const assignments =
    await dependencies.roomAssignmentRepository.listByRegistrations(
      registrationIds,
    );
  if (assignments.length === 0) return;

  const groups = await listTravelGroupsFn({ eventId }, dependencies);
  const groupByRegistration = new Map<string, string>();
  for (const entry of groups) {
    for (const member of entry.members) {
      groupByRegistration.set(member.id, entry.group.id);
    }
  }
  const placements =
    await dependencies.groupPlacementRepository.listByEvent(eventId);
  const hotelByGroup = new Map(
    placements.map((placement) => [
      placement.travelGroupId,
      placement.eventHotelId,
    ]),
  );

  const release: string[] = [];
  for (const assignment of assignments) {
    const room = await dependencies.roomRepository.get(assignment.roomId);
    const groupId = groupByRegistration.get(assignment.registrationId);
    const hotel = groupId ? hotelByGroup.get(groupId) : undefined;
    if (!room || room.eventHotelId !== hotel) {
      release.push(assignment.registrationId);
    }
  }
  if (release.length > 0) {
    await dependencies.roomAssignmentRepository.deleteByRegistrations(release);
  }
}

/**
 * Moves a registration into a specific group, or clears the override so it falls
 * back to the derived rule. Both the registration and the target group must
 * belong to the event. A room outside the new group's hotel is released, and a
 * subgroup left empty is deleted (on the next sync).
 */
export async function assignTravelGroupFn(
  payload: {
    eventId: string;
    registrationId: string;
    travelGroupId: string | null;
    assignedBy: string | null;
  },
  dependencies: GroupDeps & RoomDeps,
): Promise<void> {
  const registration = await dependencies.registrationRepository.get(
    payload.registrationId,
  );
  if (!registration || registration.eventId !== payload.eventId) {
    throw new RegistrationNotInEventError();
  }

  if (payload.travelGroupId === null) {
    await dependencies.travelGroupOverrideRepository.clearForRegistration(
      payload.registrationId,
    );
  } else {
    const group = await dependencies.travelGroupRepository.get(
      payload.travelGroupId,
    );
    if (!group || group.eventId !== payload.eventId) {
      throw new TravelGroupNotFoundError();
    }

    await dependencies.travelGroupOverrideRepository.set({
      registrationId: payload.registrationId,
      travelGroupId: payload.travelGroupId,
      assignedBy: payload.assignedBy,
    });
  }

  await releaseRoomsOutsideGroupHotel(
    payload.eventId,
    [payload.registrationId],
    dependencies,
  );
}

/** Sets or clears (`null`) the staff-only note on a travel group. */
export async function setTravelGroupNoteFn(
  payload: { eventId: string; travelGroupId: string; note: string | null },
  dependencies: Pick<GroupDeps, "travelGroupRepository">,
): Promise<TravelGroup> {
  const group = await dependencies.travelGroupRepository.get(
    payload.travelGroupId,
  );
  if (!group || group.eventId !== payload.eventId) {
    throw new TravelGroupNotFoundError();
  }
  const updated = await dependencies.travelGroupRepository.update(group.id, {
    note: payload.note,
  });
  if (!updated) throw new TravelGroupNotFoundError();
  return updated;
}

/** "СУ Х - София" → "СУ Х - София (2)", "(3)", … — the first unused number. */
function subgroupName(source: TravelGroup, taken: Set<string>): string {
  // A subgroup split again numbers off the original name, not "(2) (2)".
  // Only subgroups are stripped: a singleton's name ends in "(<code>)".
  const base = isSubgroup(source)
    ? source.name.replace(/ \(\d+\)$/, "")
    : source.name;
  for (let n = 2; ; n += 1) {
    const name = `${base} (${n})`;
    if (!taken.has(name)) return name;
  }
}

/**
 * Splits some members off a group into a new subgroup — for a group that
 * divides at the last minute, e.g. part of it without accommodation.
 *
 * The subgroup starts in the source group's hotel (or none) unless
 * `eventHotelId` says otherwise (`null` = no hotel); a manual placement there
 * is pinned like any hand move. Members keep a room in that hotel and lose a
 * room anywhere else. A subgroup split down to nobody is deleted.
 */
export async function splitTravelGroupFn(
  payload: {
    eventId: string;
    travelGroupId: string;
    registrationIds: string[];
    eventHotelId?: string | null;
    assignedBy: string | null;
  },
  dependencies: GroupDeps &
    RoomDeps & { eventHotelRepository: EventHotelRepository },
): Promise<TravelGroup> {
  const groups = await listTravelGroupsFn(
    { eventId: payload.eventId },
    dependencies,
  );
  const source = groups.find((entry) => entry.group.id === payload.travelGroupId);
  if (!source) throw new TravelGroupNotFoundError();

  const memberIds = new Set(source.members.map((member) => member.id));
  const registrationIds = [...new Set(payload.registrationIds)];
  if (registrationIds.some((id) => !memberIds.has(id))) {
    throw new NotGroupMembersError();
  }

  let eventHotelId: string | null;
  if (payload.eventHotelId === undefined) {
    const placement =
      await dependencies.groupPlacementRepository.findByTravelGroup(
        source.group.id,
      );
    eventHotelId = placement?.eventHotelId ?? null;
  } else {
    eventHotelId = payload.eventHotelId;
    if (eventHotelId !== null) {
      const eventHotel =
        await dependencies.eventHotelRepository.get(eventHotelId);
      if (!eventHotel || eventHotel.eventId !== payload.eventId) {
        throw new SplitHotelNotFoundError();
      }
    }
  }

  const subgroup = await dependencies.travelGroupRepository.create({
    eventId: payload.eventId,
    schoolId: null,
    ownerRegistrationId: null,
    name: subgroupName(
      source.group,
      new Set(groups.map((entry) => entry.group.name)),
    ),
  });

  for (const registrationId of registrationIds) {
    await dependencies.travelGroupOverrideRepository.set({
      registrationId,
      travelGroupId: subgroup.id,
      assignedBy: payload.assignedBy,
    });
  }

  if (eventHotelId !== null) {
    await dependencies.groupPlacementRepository.place({
      eventId: payload.eventId,
      travelGroupId: subgroup.id,
      eventHotelId,
      source: "manual",
      pinned: true,
      runId: null,
    });
  }

  await releaseRoomsOutsideGroupHotel(
    payload.eventId,
    registrationIds,
    dependencies,
  );
  // Deletes the source when it was a subgroup that is now empty.
  await syncTravelGroupsFn({ eventId: payload.eventId }, dependencies);

  return subgroup;
}

/**
 * Groups joined to where they're staying and which rooms their members occupy —
 * the shape both the admin "hotels & groups" board and the per-hotel room
 * manager read.
 */
export interface HotelGroupsView {
  eventHotelId: string;
  hotelId: string;
  /** The catalog hotel's name; its id if the catalog no longer has it. */
  name: string;
  capacity: number | null;
  groups: {
    group: TravelGroup;
    members: Registration[];
    placement: GroupPlacement;
  }[];
  rooms: { room: Room; occupants: RoomAssignment[] }[];
}

export async function listHotelGroupsFn(
  payload: { eventId: string; eventHotelId?: string },
  dependencies: GroupDeps & {
    eventHotelRepository: EventHotelRepository;
    hotelRepository: HotelRepository;
    groupPlacementRepository: GroupPlacementRepository;
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
  },
): Promise<HotelGroupsView[]> {
  const eventHotels = (
    await dependencies.eventHotelRepository.listByEvent(payload.eventId)
  ).filter(
    (hotel) =>
      !payload.eventHotelId || hotel.id === payload.eventHotelId,
  );

  const withMembers = await listTravelGroupsFn(
    { eventId: payload.eventId },
    dependencies,
  );
  const byGroupId = new Map(
    withMembers.map((entry) => [entry.group.id, entry]),
  );

  const placements = await dependencies.groupPlacementRepository.listByEvent(
    payload.eventId,
  );
  const rooms = await dependencies.roomRepository.listByEventHotels(
    eventHotels.map((hotel) => hotel.id),
  );
  const assignments = await dependencies.roomAssignmentRepository.listByRooms(
    rooms.map((room) => room.id),
  );
  const hotelNameById = new Map(
    (await dependencies.hotelRepository.listAll()).map((hotel) => [
      hotel.id,
      hotel.name,
    ]),
  );

  return eventHotels.map((eventHotel) => ({
    eventHotelId: eventHotel.id,
    hotelId: eventHotel.hotelId,
    name: hotelNameById.get(eventHotel.hotelId) ?? eventHotel.hotelId,
    capacity: eventHotel.capacity,
    groups: placements
      .filter((placement) => placement.eventHotelId === eventHotel.id)
      .flatMap((placement) => {
        const entry = byGroupId.get(placement.travelGroupId);
        if (!entry) return [];
        return [{ group: entry.group, members: entry.members, placement }];
      })
      .sort((a, b) => a.group.name.localeCompare(b.group.name)),
    rooms: rooms
      .filter((room) => room.eventHotelId === eventHotel.id)
      .map((room) => ({
        room,
        occupants: assignments.filter(
          (assignment) => assignment.roomId === room.id,
        ),
      })),
  }));
}
