import type {
  AdditionalCategoryChanges,
  BoardingChanges,
  BusAssignmentRepository,
  BusRepository,
  CategoryLabelRepository,
  CategoryRepository,
  CertificateChanges,
  ParticipantDirectory,
  ParticipantGroupRepository,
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
import { loadChosenLabelsFn } from "../category/categoryLabelFns";
import {
  isIncompleteRegistration,
  mainParticipation,
  replacementIdsOf,
  turnInParticipationsOf,
} from "../../core";
import { findEscortedBusFn, isEscortOnly } from "../accommodation/escortFns";
import { travelGroupsVersionOf } from "../accommodation/travelGroupFns";
import { additionalCategoriesOf } from "../registration/listParticipantsFn";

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

const by = <T extends { registrationId: string }>(rows: T[]) =>
  new Map(rows.map((row) => [row.registrationId, row]));

/** What {@link changedRegistrations} reads: every source a desk shows a field of. */
export interface ChangeSources {
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  participantLogisticsRepository: Pick<ParticipantLogisticsRepository, "listByEvent">;
  participantPaymentRepository: Pick<ParticipantPaymentRepository, "listByEvent">;
  busAssignmentRepository: Pick<BusAssignmentRepository, "listByEvent">;
}

/**
 * The one answer to "which registrations of the event changed since": a
 * registration is changed when any of its sources was stamped after `since` —
 * the registration, any of its participations (turn-in, group, certificate),
 * its logistics (coming, boarded, arrived, note), its payment state or its
 * coach assignment. Every endpoint uses it and picks its own fields, so a desk
 * may receive a row that changed for a reason it does not display; applying it
 * is harmless. Without `since` every registration is changed.
 */
async function changedRegistrations(
  payload: { eventId: string; since?: Date },
  dependencies: ChangeSources,
) {
  const [registrations, logistics, payments, assignments] = await Promise.all([
    dependencies.registrationRepository.listByEvent(payload.eventId),
    dependencies.participantLogisticsRepository.listByEvent(payload.eventId),
    dependencies.participantPaymentRepository.listByEvent(payload.eventId),
    dependencies.busAssignmentRepository.listByEvent(payload.eventId),
  ]);
  const logisticsOf = by(logistics);
  const paymentOf = by(payments);
  const assignmentOf = by(assignments);
  const isChanged = changedSince(payload.since);
  const changed = registrations.filter((registration) =>
    isChanged(
      registration.updatedAt,
      ...registration.participations.map((p) => p.updatedAt),
      logisticsOf.get(registration.id)?.updatedAt,
      paymentOf.get(registration.id)?.updatedAt,
      assignmentOf.get(registration.id)?.updatedAt,
    ),
  );
  return { registrations, changed, logisticsOf, paymentOf, assignmentOf };
}

/** The event's category names, read only when some row needs them. */
async function categoryNamesFor(
  eventId: string,
  changed: Registration[],
  categoryRepository: Pick<CategoryRepository, "listByEvent">,
): Promise<Map<string, string>> {
  if (changed.length === 0) return new Map();
  const categories = await categoryRepository.listByEvent(eventId);
  return new Map(categories.map((category) => [category.id, category.name]));
}

/**
 * Work submission of the event's registrations, whether each came (the
 * Registry's arrival) and whether each is marked „Няма да дойде“, changed
 * since `since`.
 */
export async function listTurnInChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: ChangeSources & {
    participantGroupRepository: Pick<ParticipantGroupRepository, "getAll">;
    categoryLabelRepository: Pick<CategoryLabelRepository, "listByIds">;
  },
): Promise<TurnInChanges> {
  const { changed, logisticsOf } = await changedRegistrations(
    payload,
    dependencies,
  );
  const groupNames = new Map(
    changed.length > 0
      ? (
          await dependencies.participantGroupRepository.getAll({
            constraints: [
              { field: "eventId", operator: "eq", value: payload.eventId },
            ],
          })
        ).map((group) => [group.id, group.name])
      : [],
  );
  const chosenLabels = await loadChosenLabelsFn(changed, dependencies);
  return {
    cursor: payload.now,
    changes: changed.map((registration) => ({
      registrationId: registration.id,
      active: isActive(registration.status),
      turnedInAt: mainParticipation(registration).turnedInAt,
      participations: turnInParticipationsOf(registration, groupNames, chosenLabels),
      attended: logisticsOf.get(registration.id)?.arrivedAt != null,
      willAttend: logisticsOf.get(registration.id)?.willAttend ?? true,
    })),
  };
}

/**
 * Certificate marks of the event's registrations, per participation, and
 * whether each came (the Registry's arrival), changed since `since`. Rank and laureate are left out:
 * they come from the scores, and the list brings them when it loads.
 */
export async function listCertificateChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: ChangeSources,
): Promise<CertificateChanges> {
  const { changed, logisticsOf } = await changedRegistrations(
    payload,
    dependencies,
  );
  return {
    cursor: payload.now,
    changes: changed.map((registration) => ({
      registrationId: registration.id,
      active: isActive(registration.status),
      participations: registration.participations.map((p) => ({
        id: p.id,
        isMain: p.isMain,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
        certificateWritten: p.certificateWritten,
      })),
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
  dependencies: ChangeSources & {
    busRepository: Pick<BusRepository, "listByEvent">;
    categoryRepository: Pick<CategoryRepository, "listByEvent">;
    participantDirectory: Pick<ParticipantDirectory, "findById">;
    travelGroupRepository: Pick<TravelGroupRepository, "listByEvent">;
    travelGroupOverrideRepository: Pick<TravelGroupOverrideRepository, "listByRegistrations">;
  },
): Promise<RegistryChanges> {
  const {
    registrations,
    changed: changedRows,
    logisticsOf,
    assignmentOf,
  } = await changedRegistrations(payload, dependencies);
  const busOf = coachOf(
    assignmentOf,
    await dependencies.busRepository.listByEvent(payload.eventId),
  );
  const incomplete = await incompleteOf(
    registrations,
    changedRows,
    dependencies.participantDirectory,
  );
  const categoryNames = await categoryNamesFor(
    payload.eventId,
    changedRows,
    dependencies.categoryRepository,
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
        additionalCategories: additionalCategoriesOf(registration, categoryNames),
      };
    }),
  };
}

/** The categories of the event's registrations, changed since `since`. */
export async function listAdditionalCategoryChangesFn(
  payload: { eventId: string; since?: Date; now: Date },
  dependencies: ChangeSources & {
    categoryRepository: Pick<CategoryRepository, "listByEvent">;
  },
): Promise<AdditionalCategoryChanges> {
  const { changed } = await changedRegistrations(payload, dependencies);
  const categoryNames = await categoryNamesFor(
    payload.eventId,
    changed,
    dependencies.categoryRepository,
  );
  return {
    cursor: payload.now,
    changes: changed.map((registration) => ({
      registrationId: registration.id,
      active: isActive(registration.status),
      categoryId: mainParticipation(registration).categoryId,
      additionalCategories: additionalCategoriesOf(registration, categoryNames),
    })),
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
  dependencies: ChangeSources & {
    busRepository: BusRepository;
    participantDirectory: Pick<ParticipantDirectory, "findById">;
    travelGroupRepository: Pick<TravelGroupRepository, "listByEvent">;
    travelGroupOverrideRepository: Pick<TravelGroupOverrideRepository, "listByRegistrations">;
  },
): Promise<BoardingChanges> {
  const { registrations, changed, logisticsOf, paymentOf, assignmentOf } =
    await changedRegistrations(payload, dependencies);
  const busOf = coachOf(
    assignmentOf,
    await dependencies.busRepository.listByEvent(payload.eventId),
  );

  let onCoach: (registrationId: string) => boolean = () => true;
  if (isEscortOnly(payload.principal)) {
    const bus = await findEscortedBusFn(
      { eventId: payload.eventId, subject: payload.principal.subject },
      dependencies,
    );
    onCoach = (registrationId) =>
      bus !== null && assignmentOf.get(registrationId)?.busId === bus.id;
  }

  const changedRows = changed.filter((registration) =>
    onCoach(registration.id),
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
