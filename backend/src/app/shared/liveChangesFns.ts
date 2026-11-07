import type {
  BoardingChanges,
  BusAssignmentRepository,
  BusRepository,
  CertificateChanges,
  ParticipantDirectory,
  ParticipantLogisticsRepository,
  ParticipantPaymentRepository,
  Principal,
  RegistrationRepository,
  RegistryChanges,
  TravelGroupOverrideRepository,
  TravelGroupRepository,
  TurnInChanges,
  Registration,
} from "../../core";
import { isIncompleteRegistration, replacementIdsOf } from "../../core";
import { findEscortedBusFn, isEscortOnly } from "../accommodation/escortFns";
import { travelGroupsVersionOf } from "../accommodation/travelGroupFns";

/**
 * The rows a desk polls for instead of reloading the participant list (the
 * Turn-in, boarding, certificates and Registry desks, mostly phones on a poor
 * connection): only what
 * others change while it works, only for rows changed since `since`.
 *
 * A write stamps `updatedAt` just before it commits, so a row may become
 * visible a moment after its stamp; rows from `OVERLAP_MS` before `since` are
 * sent again. A client applies a change idempotently, so a repeat is harmless.
 */
export const OVERLAP_MS = 10_000;

const isActive = (status: string) =>
  status === "confirmed" || status === "waitlisted";

/** Rows stamped after `since` (less the overlap); every row without one. */
function changedSince(since: Date | undefined) {
  const from = since ? since.getTime() - OVERLAP_MS : -Infinity;
  return (...stamps: (Date | undefined)[]) =>
    stamps.some((stamp) => stamp !== undefined && stamp.getTime() > from);
}

/**
 * Work submission of the event's registrations, whether each came (the
 * Registry's arrival) and whether each is marked „Няма да дойде“, changed
 * since `since`.
 */
export async function listTurnInChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: {
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
    participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
  },
): Promise<TurnInChanges> {
  const changed = changedSince(payload.since);
  const [registrations, logistics] = await Promise.all([
    dependencies.registrationRepository.listByEvent(payload.eventId),
    dependencies.participantLogisticsRepository.listByEvent(payload.eventId),
  ]);
  const logisticsOf = new Map(logistics.map((row) => [row.registrationId, row]));
  return {
    cursor: payload.now,
    changes: registrations
      .filter((registration) =>
        changed(registration.updatedAt, logisticsOf.get(registration.id)?.updatedAt),
      )
      .map((registration) => ({
        registrationId: registration.id,
        active: isActive(registration.status),
        turnedInAt: registration.turnedInAt,
        attended: logisticsOf.get(registration.id)?.arrivedAt != null,
        willAttend: logisticsOf.get(registration.id)?.willAttend ?? true,
      })),
  };
}

/**
 * Certificate flags of the event's registrations, and whether each came (the
 * Registry's arrival), changed since `since`. Rank and laureate are left out:
 * they come from the scores, and the list brings them when it loads.
 */
export async function listCertificateChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: {
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
    participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
  },
): Promise<CertificateChanges> {
  const changed = changedSince(payload.since);
  const [registrations, logistics] = await Promise.all([
    dependencies.registrationRepository.listByEvent(payload.eventId),
    dependencies.participantLogisticsRepository.listByEvent(payload.eventId),
  ]);
  const logisticsOf = new Map(logistics.map((row) => [row.registrationId, row]));
  return {
    cursor: payload.now,
    changes: registrations
      .filter((registration) =>
        changed(registration.updatedAt, logisticsOf.get(registration.id)?.updatedAt),
      )
      .map((registration) => ({
        registrationId: registration.id,
        active: isActive(registration.status),
        certificateWritten: registration.certificateWritten,
        handwrittenCertificate: registration.handwrittenCertificate,
        attended: logisticsOf.get(registration.id)?.arrivedAt != null,
      })),
  };
}

/**
 * The Registry's view of each participant (coming, boarded, arrived, the staff
 * note, the coach, the payment answers given at registration) changed since
 * `since`, and the fingerprint of the travel groups.
 */
export async function listRegistryChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: {
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
    participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
    busAssignmentRepository: Pick<BusAssignmentRepository, "listByEvent">;
    busRepository: Pick<BusRepository, "listByEvent">;
    participantDirectory: Pick<ParticipantDirectory, "findById">;
    travelGroupRepository: Pick<TravelGroupRepository, "listByEvent">;
    travelGroupOverrideRepository: Pick<TravelGroupOverrideRepository, "listByRegistrations">;
  },
): Promise<RegistryChanges> {
  const changed = changedSince(payload.since);
  const [registrations, logistics, assignments, buses] = await Promise.all([
    dependencies.registrationRepository.listByEvent(payload.eventId),
    dependencies.participantLogisticsRepository.listByEvent(payload.eventId),
    dependencies.busAssignmentRepository.listByEvent(payload.eventId),
    dependencies.busRepository.listByEvent(payload.eventId),
  ]);
  const logisticsOf = new Map(logistics.map((row) => [row.registrationId, row]));
  const assignmentOf = new Map(assignments.map((row) => [row.registrationId, row]));
  const busOf = coachOf(assignmentOf, buses);
  const changedRows = registrations.filter((registration) =>
    changed(
      registration.updatedAt,
      logisticsOf.get(registration.id)?.updatedAt,
      assignmentOf.get(registration.id)?.updatedAt,
    ),
  );
  const incomplete = await incompleteOf(
    registrations,
    changedRows,
    dependencies.participantDirectory,
  );
  return {
    cursor: payload.now,
    travelGroupsVersion: await travelGroupsVersionOf(
      payload.eventId,
      registrations,
      dependencies,
    ),
    changes: changedRows.map((registration) => {
      const row = logisticsOf.get(registration.id);
      return {
        registrationId: registration.id,
        active: isActive(registration.status),
        busId: busOf(registration.id),
        willAttend: row?.willAttend ?? true,
        boardedAt: row?.boardedAt ?? null,
        arrivedAt: row?.arrivedAt ?? null,
        note: row?.note ?? null,
        payment: registration.payment,
        incomplete: incomplete.get(registration.id) ?? false,
      };
    }),
  };
}

/**
 * „Недовършена регистрация“ for the changed rows, so a completion made on
 * another desk clears it. A replacement's profile is read from the directory
 * (cached); a failed read leaves the profile out, as the list does.
 */
async function incompleteOf(
  registrations: Registration[],
  changedRows: Registration[],
  participantDirectory: Pick<ParticipantDirectory, "findById">,
): Promise<Map<string, boolean>> {
  const replacementIds = replacementIdsOf(registrations);
  const entries = await Promise.all(
    changedRows.map(async (registration): Promise<[string, boolean]> => {
      const isReplacement = replacementIds.has(registration.id);
      const profile = isReplacement
        ? await participantDirectory
            .findById(registration.logtoSubject)
            .catch(() => null)
        : null;
      return [
        registration.id,
        isIncompleteRegistration(registration, profile, isReplacement),
      ];
    }),
  );
  return new Map(entries);
}

/** The coach as the participant list has it: none when the coach is gone. */
function coachOf(
  assignmentOf: Map<string, { busId: string }>,
  buses: { id: string }[],
) {
  const busIds = new Set(buses.map((bus) => bus.id));
  return (registrationId: string) => {
    const busId = assignmentOf.get(registrationId)?.busId;
    return busId && busIds.has(busId) ? busId : null;
  };
}

/**
 * Boarding, „Няма да дойде“, Logistics' call and the transport paid on the bus,
 * with each passenger's coach and the payment answers given at registration,
 * changed since `since`, and the fingerprint of the travel groups. An escort
 * without `logistics:admin` gets only the passengers of the coach they escort
 * (none without one).
 */
export async function listBoardingChangesFn(
  payload: { eventId: string; since?: Date; now: Date; principal: Principal },
  dependencies: {
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
    participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
    participantPaymentRepository: Pick<ParticipantPaymentRepository, "listByEvent">;
    busAssignmentRepository: Pick<BusAssignmentRepository, "listByEvent">;
    busRepository: BusRepository;
    participantDirectory: Pick<ParticipantDirectory, "findById">;
    travelGroupRepository: Pick<TravelGroupRepository, "listByEvent">;
    travelGroupOverrideRepository: Pick<TravelGroupOverrideRepository, "listByRegistrations">;
  },
): Promise<BoardingChanges> {
  const changed = changedSince(payload.since);
  const [registrations, logistics, payments, assignments, buses] = await Promise.all([
    dependencies.registrationRepository.listByEvent(payload.eventId),
    dependencies.participantLogisticsRepository.listByEvent(payload.eventId),
    dependencies.participantPaymentRepository.listByEvent(payload.eventId),
    dependencies.busAssignmentRepository.listByEvent(payload.eventId),
    dependencies.busRepository.listByEvent(payload.eventId),
  ]);
  const by = <T extends { registrationId: string }>(rows: T[]) =>
    new Map(rows.map((row) => [row.registrationId, row]));
  const logisticsOf = by(logistics);
  const paymentOf = by(payments);
  const assignmentOf = by(assignments);
  const busOf = coachOf(assignmentOf, buses);

  let onCoach: (registrationId: string) => boolean = () => true;
  if (isEscortOnly(payload.principal)) {
    const bus = await findEscortedBusFn(
      { eventId: payload.eventId, subject: payload.principal.subject },
      dependencies,
    );
    onCoach = (registrationId) =>
      bus !== null && assignmentOf.get(registrationId)?.busId === bus.id;
  }

  const changedRows = registrations
    .filter((registration) => onCoach(registration.id))
    .filter((registration) =>
      changed(
        registration.updatedAt,
        logisticsOf.get(registration.id)?.updatedAt,
        paymentOf.get(registration.id)?.updatedAt,
        assignmentOf.get(registration.id)?.updatedAt,
      ),
    );
  const incomplete = await incompleteOf(
    registrations,
    changedRows,
    dependencies.participantDirectory,
  );
  return {
    cursor: payload.now,
    travelGroupsVersion: await travelGroupsVersionOf(
      payload.eventId,
      registrations,
      dependencies,
    ),
    changes: changedRows.map((registration) => ({
      registrationId: registration.id,
      active: isActive(registration.status),
      busId: busOf(registration.id),
      boardedAt: logisticsOf.get(registration.id)?.boardedAt ?? null,
      willAttend: logisticsOf.get(registration.id)?.willAttend ?? true,
      logisticsCallStatus:
        logisticsOf.get(registration.id)?.logisticsCallStatus ?? "not_called",
      transportOnBusStatus:
        paymentOf.get(registration.id)?.transportOnBusStatus ?? null,
      payment: registration.payment,
      incomplete: incomplete.get(registration.id) ?? false,
    })),
  };
}
