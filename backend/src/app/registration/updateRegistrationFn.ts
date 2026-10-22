import type {
  BusAssignmentRepository,
  Registration,
  RegistrationRepository,
  TransportOptionGroupRepository,
  SetRegistrationStatus,
  UpdateRegistration,
} from "../../core";
import { DomainError } from "../../core";
import { withCheckedTransportOptions } from "./myRegistrationFns";

export class CancelledRegistrationImmutableError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super("Отказана регистрация не може да бъде редактирана или възстановена");
  }
}

/** A field only `events:admin` may change was sent by a desk. */
export class AdminOnlyRegistrationFieldError extends DomainError {
  readonly status = 403 as const;

  constructor() {
    super("Тази промяна изисква администратор на състезанията");
  }
}

const EVENTS_ADMIN_ONLY_FIELDS = ["attended"] as const;

/** The desks edit the form; attendance stays `events:admin`. */
export function assertMayEditFields(
  input: UpdateRegistration,
  scopes: readonly string[],
): void {
  if (scopes.includes("events:admin")) return;
  if (EVENTS_ADMIN_ONLY_FIELDS.some((field) => field in input)) {
    throw new AdminOnlyRegistrationFieldError();
  }
}

interface Payload {
  id: string;
  input: UpdateRegistration;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  transportOptionGroupRepository: TransportOptionGroupRepository;
  busAssignmentRepository: BusAssignmentRepository;
}

/**
 * Staff edit of a registration (enrollment fields, attendance). Transport
 * answers are re-validated against the event's options when touched, but staff
 * may leave required questions unanswered (they're fixing data, not registering).
 * Switching to personal transport takes the participant off their coach; run
 * inside a unit of work so that and the edit commit together.
 */
export async function updateRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration | null> {
  const existing = await dependencies.registrationRepository.get(payload.id);
  if (!existing) return null;
  if (
    existing.status === "cancelled_by_participant" ||
    existing.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  const input = await withCheckedTransportOptions(
    existing,
    payload.input,
    dependencies,
    { enforceRequired: false },
  );
  if (input.transportationType === "personal") {
    await dependencies.busAssignmentRepository.deleteByRegistrations([
      payload.id,
    ]);
  }
  return dependencies.registrationRepository.update(payload.id, input);
}

interface StatusPayload {
  id: string;
  input: SetRegistrationStatus;
}

/** Confirm or waitlist a registration; cancelled ones stay cancelled. */
export async function setRegistrationStatusFn(
  payload: StatusPayload,
  dependencies: { registrationRepository: RegistrationRepository },
): Promise<Registration | null> {
  const existing = await dependencies.registrationRepository.get(payload.id);
  if (!existing) return null;
  if (
    existing.status === "cancelled_by_participant" ||
    existing.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  return dependencies.registrationRepository.update(payload.id, {
    status: payload.input.status,
  });
}
