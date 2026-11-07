import {
  deriveArrivalStatus,
  parseSubstitutionSnapshot,
  type LoggerService,
  type ArrivalStatus,
  type BusAssignmentRepository,
  type CallStatus,
  type BusRepository,
  type EventHotelRepository,
  type GroupPlacementRepository,
  type HotelRepository,
  type ParticipantDirectory,
  type ParticipantLogisticsRepository,
  type ParticipantPaymentRepository,
  type ParticipantProfile,
  type PaymentStatus,
  type Registration,
  type RegistrationRepository,
  type RoomAssignmentRepository,
  type RoomRepository,
  type SchoolRepository,
  type TravelGroupOverrideRepository,
  type TravelGroupRepository,
} from "../../core";
import { listTravelGroupsFn } from "./travelGroupFns";

/**
 * One read model behind all four operational views.
 *
 * The admissioner desk, the two bus screens and the hotel participant table are
 * the *same population* with different columns and different write affordances,
 * so they share one projection rather than four near-duplicate queries. Each
 * view picks the fields it renders; the differences live in scope and in the
 * write endpoints, not here.
 *
 * Names, phones and gender come from Logto through the `ParticipantDirectory` —
 * they are never stored in this database.
 */

export interface OperationalParticipant {
  registration: Registration;
  /** Logto profile: names, phone, gender. Null when the lookup fails. */
  participant: ParticipantProfile | null;
  /** The accompanying adult, resolved from `guardianSubject`. */
  guardian: { subject: string; name: string | null; phone: string | null } | null;
  school: { id: string; name: string; settlement: string } | null;
  /**
   * `manual`: moved here by hand (an override), so it can be undone. `note`:
   * the staff-only note on the whole group.
   */
  travelGroup: {
    id: string;
    name: string;
    manual: boolean;
    note: string | null;
  } | null;
  hotel: { eventHotelId: string; hotelId: string; name: string } | null;
  room: { id: string; label: string } | null;
  bus: { id: string; name: string } | null;
  logistics: {
    willAttend: boolean;
    boardedAt: Date | null;
    arrivedAt: Date | null;
    badgeIssuedAt: Date | null;
    /** Projected through the single canonical mapping. */
    status: ArrivalStatus;
    callStatus: CallStatus;
    /** Logistics' own call (the escorts'). */
    logisticsCallStatus: CallStatus;
    /** Staff-only note (rooming requests etc.). */
    note: string | null;
  };
  payment: {
    accommodationStatus: PaymentStatus | null;
    transportAdvanceStatus: PaymentStatus | null;
    transportOnBusStatus: PaymentStatus | null;
  };
}

export interface OperationalTotals {
  total: number;
  willAttend: number;
  notComing: number;
  boarded: number;
  arrived: number;
  badgesIssued: number;
  /** Participants who need a bed from us (i.e. not "БЕЗ настаняване"). */
  needAccommodation: number;
  /** Participants on organised transport. */
  organisedTransport: number;
}

export interface OperationalView {
  participants: OperationalParticipant[];
  historicalSubstitutions: OperationalParticipant[];
  totals: OperationalTotals;
}

type ViewDeps = {
  registrationRepository: RegistrationRepository;
  schoolRepository: SchoolRepository;
  travelGroupRepository: TravelGroupRepository;
  travelGroupOverrideRepository: TravelGroupOverrideRepository;
  eventHotelRepository: EventHotelRepository;
  hotelRepository: HotelRepository;
  roomRepository: RoomRepository;
  roomAssignmentRepository: RoomAssignmentRepository;
  groupPlacementRepository: GroupPlacementRepository;
  busRepository: BusRepository;
  busAssignmentRepository: BusAssignmentRepository;
  participantLogisticsRepository: ParticipantLogisticsRepository;
  participantPaymentRepository: ParticipantPaymentRepository;
  participantDirectory: ParticipantDirectory;
  loggerService?: LoggerService;
};

const EMPTY_LOGISTICS = {
  willAttend: true,
  boardedAt: null,
  arrivedAt: null,
  badgeIssuedAt: null,
  callStatus: "not_called",
  logisticsCallStatus: "not_called",
  note: null,
} as const;

/**
 * Builds the projection for one event.
 *
 * Filtering (by hotel, by bus, by boarding state, free-text search) is left to
 * the client: the population is a few hundred rows, every view filters on a
 * different combination, and four filter DSLs on the server would be more
 * surface than the SPA saves. Revisit if an event ever gets large enough that
 * this stops being true.
 */
export async function listOperationalParticipantsFn(
  payload: { eventId: string },
  dependencies: ViewDeps,
): Promise<OperationalView> {
  const { eventId } = payload;

  const groups = await listTravelGroupsFn({ eventId }, dependencies);
  const activeRegistrations = groups
    .flatMap((entry) => entry.members)
    .filter(isActive);
  const historicalRegistrations = dependencies.registrationRepository.getAll
    ? await dependencies.registrationRepository.getAll({
        constraints: [
          { field: "eventId", operator: "eq", value: eventId },
          {
            field: "status",
            operator: "in",
            value: ["cancelled_by_admin", "cancelled_by_participant"],
          },
          {
            field: "cancellationReason",
            operator: "like",
            value: "Заменен от %",
          },
        ],
      })
    : [];
  const registrations = [...activeRegistrations, ...historicalRegistrations];
  const registrationIds = registrations.map((row) => row.id);

  const overridden = new Set(
    (
      await dependencies.travelGroupOverrideRepository.listByRegistrations(
        registrationIds,
      )
    ).map((row) => row.registrationId),
  );
  const groupByRegistration = new Map<
    string,
    NonNullable<OperationalParticipant["travelGroup"]>
  >();
  for (const entry of groups) {
    for (const member of entry.members) {
      groupByRegistration.set(member.id, {
        id: entry.group.id,
        name: entry.group.name,
        manual: overridden.has(member.id),
        note: entry.group.note,
      });
    }
  }

  const [
    eventHotels,
    hotels,
    placements,
    buses,
    busAssignments,
    logistics,
    payments,
    roomAssignments,
  ] = await Promise.all([
    dependencies.eventHotelRepository.listByEvent(eventId),
    dependencies.hotelRepository.listAll(),
    dependencies.groupPlacementRepository.listByEvent(eventId),
    dependencies.busRepository.listByEvent(eventId),
    dependencies.busAssignmentRepository.listByEvent(eventId),
    dependencies.participantLogisticsRepository.listByEvent(eventId),
    dependencies.participantPaymentRepository.listByEvent(eventId),
    dependencies.roomAssignmentRepository.listByRegistrations(registrationIds),
  ]);

  const rooms = await dependencies.roomRepository.listByEventHotels(
    eventHotels.map((eventHotel) => eventHotel.id),
  );

  const hotelNameById = new Map(hotels.map((hotel) => [hotel.id, hotel.name]));
  const eventHotelById = new Map(
    eventHotels.map((eventHotel) => [eventHotel.id, eventHotel]),
  );
  const placementByGroup = new Map(
    placements.map((placement) => [placement.travelGroupId, placement]),
  );
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const roomByRegistration = new Map(
    roomAssignments.map((assignment) => [
      assignment.registrationId,
      assignment.roomId,
    ]),
  );
  const busById = new Map(buses.map((bus) => [bus.id, bus]));
  const busByRegistration = new Map(
    busAssignments.map((assignment) => [
      assignment.registrationId,
      assignment.busId,
    ]),
  );
  const logisticsByRegistration = new Map(
    logistics.map((row) => [row.registrationId, row]),
  );
  const paymentByRegistration = new Map(
    payments.map((row) => [row.registrationId, row]),
  );

  // Schools: resolved once per distinct id, not once per participant.
  const schoolIds = [
    ...new Set(
      registrations
        .map((row) => row.schoolId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const schools = await Promise.all(
    schoolIds.map(async (id) => [
      id,
      await dependencies.schoolRepository.get(id),
    ] as const),
  );
  const schoolById = new Map(schools);

  // Profiles: one lookup per distinct subject (participants AND guardians).
  // The directory memoizes with single-flight, so this collapses to far fewer
  // Management API calls than there are rows.
  const subjects = [
    ...new Set([
      ...registrations.map((row) => row.logtoSubject),
      ...registrations
        .map((row) => row.guardianSubject)
        .filter((subject): subject is string => Boolean(subject)),
    ]),
  ];

  await dependencies.participantDirectory.ensureAllIds(subjects);

  const profiles = await Promise.all(
    subjects.map(
      async (subject) =>
        [
          subject,
          await dependencies.participantDirectory
            .findById(subject)
            .catch(() => null),
        ] as const,
    ),
  );
  const profileBySubject = new Map(profiles);

  const projected: OperationalParticipant[] = registrations.map(
    (registration) => {
      const group = groupByRegistration.get(registration.id) ?? null;
      const placement = group ? placementByGroup.get(group.id) : undefined;
      const eventHotel = placement
        ? eventHotelById.get(placement.eventHotelId)
        : undefined;
      const roomId = roomByRegistration.get(registration.id);
      const room = roomId ? roomById.get(roomId) : undefined;
      const busId = busByRegistration.get(registration.id);
      const bus = busId ? busById.get(busId) : undefined;
      const state =
        logisticsByRegistration.get(registration.id) ?? EMPTY_LOGISTICS;
      const payment = paymentByRegistration.get(registration.id);
      const school = registration.schoolId
        ? schoolById.get(registration.schoolId)
        : null;
      const guardianProfile = registration.guardianSubject
        ? profileBySubject.get(registration.guardianSubject)
        : null;

      return {
        registration,
        participant: profileBySubject.get(registration.logtoSubject) ?? null,
        guardian: registration.guardianSubject
          ? {
              subject: registration.guardianSubject,
              name: guardianProfile?.name ?? null,
              phone: guardianProfile?.phone ?? null,
            }
          : null,
        school: school
          ? {
              id: school.id,
              name: school.shortName?.trim() || school.fullName,
              settlement: school.settlement,
            }
          : null,
        travelGroup: group,
        hotel:
          eventHotel && placement
            ? {
                eventHotelId: eventHotel.id,
                hotelId: eventHotel.hotelId,
                name: hotelNameById.get(eventHotel.hotelId) ?? eventHotel.hotelId,
              }
            : null,
        room: room ? { id: room.id, label: room.label } : null,
        bus: bus ? { id: bus.id, name: bus.name } : null,
        logistics: {
          willAttend: state.willAttend,
          boardedAt: state.boardedAt,
          arrivedAt: state.arrivedAt,
          badgeIssuedAt: state.badgeIssuedAt,
          status: deriveArrivalStatus(state),
          callStatus: state.callStatus,
          logisticsCallStatus: state.logisticsCallStatus,
          note: state.note,
        },
        payment: {
          accommodationStatus: payment?.accommodationStatus ?? null,
          transportAdvanceStatus: payment?.transportAdvanceStatus ?? null,
          transportOnBusStatus: payment?.transportOnBusStatus ?? null,
        },
      };
    },
  );

  const participants = projected.filter((row) => isActive(row.registration));
  const activeById = new Map(
    participants.map((row) => [row.registration.id, row]),
  );
  const registrationById = new Map(registrations.map((row) => [row.id, row]));
  const groupById = new Map(
    groups.map((entry) => [entry.group.id, entry.group]),
  );
  const historicalSubstitutions = projected.filter(
    (row) => !isActive(row.registration),
  );
  for (const historical of historicalSubstitutions) {
    const snapshot = parseSubstitutionSnapshot(
      historical.registration.cancellationReason,
    );
    // Catalogs are scoped to this event. Snapshots are display-only and never
    // feed assignment, attendance totals, rooming or payment mutations.
    const snapshotBus = snapshot?.bus;
    const snapshotGroup = snapshot?.travelGroup;
    const catalogBus = snapshotBus ? busById.get(snapshotBus.id) : undefined;
    const catalogGroup = snapshotGroup
      ? groupById.get(snapshotGroup.id)
      : undefined;
    historical.bus = catalogBus
      ? { id: catalogBus.id, name: catalogBus.name }
      : (snapshotBus ?? null);
    historical.travelGroup = catalogGroup
      ? {
          id: catalogGroup.id,
          name: catalogGroup.name,
          manual: false,
          note: catalogGroup.note,
        }
      : snapshotGroup
        ? { ...snapshotGroup, manual: false, note: null }
        : null;
    let cursor = historical.registration;
    const visited = new Set([cursor.id]);
    let resolved = false;
    for (let depth = 0; depth < 10; depth += 1) {
      const link = parseSubstitutionSnapshot(cursor.cancellationReason);
      if (
        !link?.valid ||
        !link.replacementRegistrationId ||
        visited.has(link.replacementRegistrationId)
      )
        break;
      visited.add(link.replacementRegistrationId);
      const target =
        registrationById.get(link.replacementRegistrationId) ??
        (await dependencies.registrationRepository.get(
          link.replacementRegistrationId,
        ));
      if (!target || target.eventId !== eventId) break;
      registrationById.set(target.id, target);
      if (isActive(target)) {
        const terminal = activeById.get(target.id);
        if (terminal) {
          historical.bus = terminal.bus ?? historical.bus;
          historical.travelGroup =
            terminal.travelGroup ?? historical.travelGroup;
          resolved = true;
        }
        break;
      }
      cursor = target;
    }
    if (!resolved)
      dependencies.loggerService?.warn(
        "Substitution history uses display snapshot",
        {
          eventId,
          registrationId: historical.registration.id,
        },
      );
  }
  return {
    participants,
    historicalSubstitutions,
    totals: totalsOf(participants),
  };
}

function totalsOf(participants: OperationalParticipant[]): OperationalTotals {
  return {
    total: participants.length,
    willAttend: participants.filter((p) => p.logistics.willAttend).length,
    notComing: participants.filter((p) => !p.logistics.willAttend).length,
    boarded: participants.filter((p) => p.logistics.boardedAt !== null).length,
    arrived: participants.filter((p) => p.logistics.arrivedAt !== null).length,
    badgesIssued: participants.filter((p) => p.logistics.badgeIssuedAt !== null)
      .length,
    needAccommodation: participants.filter(
      (p) => p.registration.accommodationType === "organized",
    ).length,
    organisedTransport: participants.filter(
      (p) =>
        p.registration.transportationType !== null &&
        p.registration.transportationType !== "personal",
    ).length,
  };
}

function isActive(registration: Registration): boolean {
  return (
    registration.status !== "cancelled_by_admin" &&
    registration.status !== "cancelled_by_participant"
  );
}
