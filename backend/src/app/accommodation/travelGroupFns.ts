import {
  DomainError,
  type EventHotelRepository,
  type GroupPlacement,
  type GroupPlacementRepository,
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

  const groups = await dependencies.travelGroupRepository.listByEvent(eventId);
  return { groups, created };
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

  const membership = resolveGroupMembership(
    registrations.map(toGroupable),
    index,
  );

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

/**
 * Moves a registration into a specific group, or clears the override so it falls
 * back to the derived rule. Both the registration and the target group must
 * belong to the event.
 */
export async function assignTravelGroupFn(
  payload: {
    eventId: string;
    registrationId: string;
    travelGroupId: string | null;
    assignedBy: string | null;
  },
  dependencies: GroupDeps,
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
    return;
  }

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

/**
 * Groups joined to where they're staying and which rooms their members occupy —
 * the shape both the admin "hotels & groups" board and the per-hotel room
 * manager read.
 */
export interface HotelGroupsView {
  eventHotelId: string;
  hotelId: string;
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

  return eventHotels.map((eventHotel) => ({
    eventHotelId: eventHotel.id,
    hotelId: eventHotel.hotelId,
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
