import type {
  Registration,
  RegistrationRepository,
  TransportOptionGroupRepository,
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

interface Payload {
  id: string;
  input: UpdateRegistration;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  transportOptionGroupRepository: TransportOptionGroupRepository;
}

/**
 * Admin edit of a registration (status, attendance, enrollment fields). Transport
 * answers are re-validated against the event's options when touched, but staff
 * may leave required questions unanswered (they're fixing data, not registering).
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
  const { turnedIn, ...registrationInput } = input;
  return dependencies.registrationRepository.update(payload.id, {
    ...registrationInput,
    ...(turnedIn === undefined
      ? {}
      : { turnedInAt: turnedIn ? new Date() : null }),
  });
}
