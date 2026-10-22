import {
  DomainError,
  type Bus,
  type BusAssignmentRepository,
  type BusRepository,
  type ParticipantDirectory,
  type Principal,
} from "../../core";
import { InventoryNotFoundError } from "./inventoryFns";

/** One of the accounts already escorts another coach of the event. */
export class EscortTakenError extends DomainError {
  readonly status = 409 as const;
  constructor(busName: string) {
    super(`Придружителят вече е разпределен в автобус „${busName}“`);
  }
}

/** An escort acted on a participant who is not on the coach they escort. */
export class NotYourCoachError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Участникът не е в автобуса, който придружавате") {
    super(message);
  }
}

export interface EscortCandidate {
  subject: string;
  name: string | null;
  email: string | null;
  username: string | null;
}

/** Accounts that can be made escorts: everyone holding `logistics:boarding`. */
export async function listEscortCandidatesFn(dependencies: {
  participantDirectory: ParticipantDirectory;
}): Promise<EscortCandidate[]> {
  const users =
    await dependencies.participantDirectory.listByScope("logistics:boarding");
  return users
    .map((user) => ({
      subject: user.id,
      name: user.name,
      email: user.email,
      username: user.username,
    }))
    .sort((a, b) =>
      (a.name ?? a.username ?? a.subject).localeCompare(
        b.name ?? b.username ?? b.subject,
      ),
    );
}

/**
 * Replaces a coach's escorts. An account escorts at most one coach per event,
 * so naming one who already escorts another coach is refused (409) rather than
 * silently moving them.
 */
export async function setBusEscortsFn(
  payload: { eventId: string; busId: string; subjects: string[] },
  dependencies: { busRepository: BusRepository },
): Promise<Bus> {
  const buses = await dependencies.busRepository.listByEvent(payload.eventId);
  const bus = buses.find((candidate) => candidate.id === payload.busId);
  if (!bus) throw new InventoryNotFoundError("Автобусът не е намерен");
  const subjects = [...new Set(payload.subjects)];
  for (const other of buses) {
    if (other.id === bus.id) continue;
    if ((other.escortSubjects ?? []).some((s) => subjects.includes(s))) {
      throw new EscortTakenError(other.name);
    }
  }
  const updated = await dependencies.busRepository.update(bus.id, {
    escortSubjects: subjects,
  });
  if (!updated) throw new InventoryNotFoundError("Автобусът не е намерен");
  return updated;
}

/** The coach `subject` escorts in the event, if any. */
export async function findEscortedBusFn(
  payload: { eventId: string; subject: string },
  dependencies: { busRepository: BusRepository },
): Promise<Bus | null> {
  const buses = await dependencies.busRepository.listByEvent(payload.eventId);
  return (
    buses.find((bus) => (bus.escortSubjects ?? []).includes(payload.subject)) ??
    null
  );
}

/** True when the caller works as an escort only (no `logistics:admin`). */
export const isEscortOnly = (principal: Principal): boolean =>
  !principal.scopes.includes("logistics:admin");

/**
 * An escort without `logistics:admin` may act only on the passengers of the
 * coach they escort (plan §4: boarding, transport paid on the bus).
 */
export async function assertEscortsPassengerFn(
  payload: { eventId: string; registrationId: string; principal: Principal },
  dependencies: {
    busRepository: BusRepository;
    busAssignmentRepository: BusAssignmentRepository;
  },
): Promise<void> {
  if (!isEscortOnly(payload.principal)) return;
  const bus = await findEscortedBusFn(
    { eventId: payload.eventId, subject: payload.principal.subject },
    dependencies,
  );
  const assignment =
    await dependencies.busAssignmentRepository.findByRegistration(
      payload.registrationId,
    );
  if (!bus || assignment?.busId !== bus.id) throw new NotYourCoachError();
}
