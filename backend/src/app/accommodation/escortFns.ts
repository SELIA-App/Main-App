import {
  DomainError,
  type Bus,
  type BusAssignmentRepository,
  type BusRepository,
  type EventTeamRepository,
  type ParticipantDirectory,
  type Principal,
} from "../../core";
import { findEscortRole, teamSubjects } from "../team/teamFns";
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

/** Someone chosen as an escort is not on the event's team. */
export class EscortNotInTeamError extends DomainError {
  readonly status = 400 as const;
  constructor() {
    super("Придружителят трябва да е от екипа");
  }
}

/** Escorts without the escort's role were chosen and giving it was not confirmed. */
export class EscortRoleMissingError extends DomainError {
  readonly status = 409 as const;
  constructor(names: string[]) {
    super(`Нямат роля „Придружител автобус“: ${names.join(", ")}`);
  }
}

/** Logto has no role whose only permission is `logistics:boarding`. */
export class EscortRoleNotFoundError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Ролята „Придружител автобус“ не е намерена");
  }
}

/**
 * Replaces a coach's escorts. A new escort must be on the event's team (ADR
 * 0009); escorts the coach already had stay even if they are not. An account
 * escorts at most one coach per event, so naming one who already escorts
 * another coach is refused (409) rather than silently moving them.
 *
 * Escorts without the escort's role get it when `grantRole` confirms it
 * (otherwise 409). The role is given before the coach is saved, so a failed
 * grant changes nothing; it is never taken away again.
 */
export async function setBusEscortsFn(
  payload: {
    eventId: string;
    busId: string;
    subjects: string[];
    grantRole?: boolean;
  },
  dependencies: {
    busRepository: BusRepository;
    eventTeamRepository: Pick<EventTeamRepository, "listByEvent">;
    participantDirectory: Pick<
      ParticipantDirectory,
      "listRoles" | "assignRole" | "findById"
    >;
  },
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
  const added = subjects.filter((s) => !(bus.escortSubjects ?? []).includes(s));
  if (added.length > 0) {
    const team = await teamSubjects(payload.eventId, dependencies);
    if (added.some((subject) => !team.has(subject))) {
      throw new EscortNotInTeamError();
    }
  }

  const { participantDirectory } = dependencies;
  const role = findEscortRole(await participantDirectory.listRoles());
  const missing = subjects.filter((s) => !role?.subjects.includes(s));
  if (missing.length > 0) {
    if (!payload.grantRole) {
      const profiles = await Promise.all(
        missing.map((subject) => participantDirectory.findById(subject)),
      );
      throw new EscortRoleMissingError(
        missing.map((subject, i) => profiles[i]?.name ?? subject),
      );
    }
    if (!role) throw new EscortRoleNotFoundError();
    for (const subject of missing) {
      await participantDirectory.assignRole(subject, role.id);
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
