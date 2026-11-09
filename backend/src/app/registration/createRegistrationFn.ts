import {
  DomainError,
  UniqueConstraintError,
  type CategoryLabelRepository,
  type CategoryRepository,
  type EventRepository,
  type ParticipantRepository,
  type Registration,
  type RegistrationForm,
  type RegistrationRepository,
  type TransportOptionGroupRepository,
} from "../../core";
import { assertTransportOptionsFn } from "../accommodation/transportOptionFns";
import { assertMainLabelIdAllowedFn } from "../category/categoryLabelRule";
import {
  assertMainCategoryFitsRole,
  assertMainCategoryIdAllowedFn,
} from "../category/mainCategoryRule";

export class RegistrationConflictError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Вече сте регистрирани за това състезание") {
    super(message);
  }
}

export class EventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}

export class RegistrationClosedError extends DomainError {
  readonly status = 409 as const;
  constructor(message: string) {
    super(message);
  }
}

interface Payload {
  subject: string;
  eventId: string;
  form: RegistrationForm;
  now?: Date;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  eventRepository: EventRepository;
  participantRepository: ParticipantRepository;
  categoryRepository: Pick<CategoryRepository, "get">;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
  transportOptionGroupRepository: TransportOptionGroupRepository;
}

/**
 * Self-registration: enrolls the authenticated participant (subject) into an
 * event. Rejects unknown events, events not open for registration (by status or
 * outside the registration window), duplicate enrollments, and transport
 * answers that don't match the event's configured options.
 */
export async function createRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration> {
  const { subject, eventId, form, now = new Date() } = payload;
  const normalizedForm =
    form.participationRole === "driver"
      ? {
          ...form,
          transportationType: "personal" as const,
          transportationOptions: null,
        }
      : form;
  const {
    registrationRepository,
    eventRepository,
    participantRepository,
    transportOptionGroupRepository,
  } = dependencies;

  const event = await eventRepository.get(eventId);
  if (!event) {
    throw new EventNotFoundError();
  }
  if (event.status !== "open") {
    throw new RegistrationClosedError("Регистрацията за това състезание не е отворена");
  }
  if (event.registrationOpensAt && now < event.registrationOpensAt) {
    throw new RegistrationClosedError("Регистрацията още не е започнала");
  }
  if (event.registrationClosesAt && now > event.registrationClosesAt) {
    throw new RegistrationClosedError("Регистрацията е приключила");
  }

  assertMainCategoryFitsRole(normalizedForm);
  await assertMainCategoryIdAllowedFn(
    { categoryId: normalizedForm.categoryId },
    dependencies,
  );

  await assertMainLabelIdAllowedFn(
    {
      categoryId: normalizedForm.categoryId,
      categoryLabelId: normalizedForm.categoryLabelId,
    },
    dependencies,
  );

  await assertTransportOptionsFn(
    {
      eventId,
      transportationType: normalizedForm.transportationType,
      transportationOptions: normalizedForm.transportationOptions,
    },
    { transportOptionGroupRepository },
  );

  const existing = await registrationRepository.findBySubjectAndEvent(
    subject,
    eventId,
  );
  if (existing) {
    throw new RegistrationConflictError();
  }

  const administrativelyCancelled =
    await registrationRepository.findAdminCancelledBySubjectAndEvent(subject, eventId);
  if (administrativelyCancelled) {
    throw new RegistrationConflictError("Регистрацията ви е отказана от организаторите и не можете да се регистрирате отново за това състезание");
  }

  // Resolve the participant's global 5-digit id — allocated once, then the same
  // for this person across every event. Reused as this registration's `code`.
  const code = await participantRepository.ensureCode(subject);

  // The check above wins the common case; a concurrent duplicate can still slip
  // past it and be rejected by the (event, subject) unique index. Translate that
  // lost race into the same 409 instead of leaking a 500.
  const { categoryId, subcategoryId, categoryLabelId, ...registrationFields } =
    normalizedForm;
  try {
    // The repository creates the main participation with the registration.
    return await registrationRepository.create({
      ...registrationFields,
      logtoSubject: subject,
      eventId,
      code,
      mainParticipation: {
        categoryId: categoryId ?? null,
        subcategoryId: subcategoryId ?? null,
        categoryLabelId: categoryLabelId ?? null,
      },
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw new RegistrationConflictError();
    }
    throw error;
  }
}
