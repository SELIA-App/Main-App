import {
  DomainError,
  deriveArrivalStatus,
  PAYMENT_FIELD_PERMISSIONS,
  type ArrivalStatus,
  type CallStatus,
  type ParticipantLogistics,
  type ParticipantLogisticsRepository,
  type ParticipantPayment,
  type ParticipantPaymentRepository,
  type RegistrationRepository,
  type SetParticipantPaymentBody,
  type UpsertParticipantLogisticsInput,
} from "../../core";

/** The registration isn't part of the event whose view is writing to it. */
export class LogisticsRegistrationNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Регистрацията не е намерена в това състезание") {
    super(message);
  }
}

interface LogisticsDeps {
  registrationRepository: RegistrationRepository;
  participantLogisticsRepository: ParticipantLogisticsRepository;
}

async function assertRegistrationInEvent(
  eventId: string,
  registrationId: string,
  dependencies: { registrationRepository: RegistrationRepository },
): Promise<void> {
  const registration =
    await dependencies.registrationRepository.get(registrationId);
  if (!registration || registration.eventId !== eventId) {
    throw new LogisticsRegistrationNotFoundError();
  }
}

export class CancelledOperationalRegistrationError extends DomainError {
  readonly status = 409 as const;
  constructor() {
    super("Участникът е анулиран и не може да бъде променян");
  }
}

/** Read and subsequent write must share a serializable unit of work. */
export async function assertActiveRegistrationInEvent(
  eventId: string,
  registrationId: string,
  dependencies: { registrationRepository: RegistrationRepository },
): Promise<void> {
  const registration =
    await dependencies.registrationRepository.get(registrationId);
  if (!registration || registration.eventId !== eventId)
    throw new LogisticsRegistrationNotFoundError();
  if (
    registration.status === "cancelled_by_admin" ||
    registration.status === "cancelled_by_participant"
  ) {
    throw new CancelledOperationalRegistrationError();
  }
}

/**
 * Writes only the fields it is given. Every operational view shares one
 * `participant_logistics` row, so a partial upsert is what keeps the bus staff's
 * boarding stamp from clobbering the admissioner's arrival stamp.
 */
async function writeState(
  payload: { eventId: string; registrationId: string },
  state: Omit<UpsertParticipantLogisticsInput, "eventId" | "registrationId">,
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  await assertRegistrationInEvent(
    payload.eventId,
    payload.registrationId,
    dependencies,
  );
  return dependencies.participantLogisticsRepository.upsertState({
    eventId: payload.eventId,
    registrationId: payload.registrationId,
    ...state,
  });
}

export function listLogisticsFn(
  payload: { eventId: string },
  dependencies: {
    participantLogisticsRepository: ParticipantLogisticsRepository;
  },
): Promise<ParticipantLogistics[]> {
  return dependencies.participantLogisticsRepository.listByEvent(payload.eventId);
}

/**
 * The admissioner's dropdown. Projects the single UI status back onto the
 * orthogonal facts — the inverse of {@link deriveArrivalStatus}, and the only
 * place that inverse exists.
 *
 * `not_boarded` clears both stamps (it is the "undo" of a mis-scan);
 * `arrived` deliberately leaves `boardedAt` alone, because someone who boarded
 * and then arrived is both, and someone on their own transport is only arrived.
 */
export function setArrivalStatusFn(
  payload: {
    eventId: string;
    registrationId: string;
    status: ArrivalStatus;
    actor: string | null;
    at: Date;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  const { status, actor, at } = payload;
  switch (status) {
    case "not_coming":
      return writeState(payload, { willAttend: false }, dependencies);
    case "arrived":
      return writeState(
        payload,
        { willAttend: true, arrivedAt: at, arrivedBy: actor },
        dependencies,
      );
    case "boarded":
      return writeState(
        payload,
        {
          willAttend: true,
          boardedAt: at,
          boardedBy: actor,
          arrivedAt: null,
          arrivedBy: null,
        },
        dependencies,
      );
    case "not_boarded":
      return writeState(
        payload,
        {
          willAttend: true,
          boardedAt: null,
          boardedBy: null,
          arrivedAt: null,
          arrivedBy: null,
        },
        dependencies,
      );
  }
}

/** The bus view marking someone aboard, or correcting a mis-scan. */
export function setBoardingFn(
  payload: {
    eventId: string;
    registrationId: string;
    boarded: boolean;
    actor: string | null;
    at: Date;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  return writeState(
    payload,
    payload.boarded
      ? { boardedAt: payload.at, boardedBy: payload.actor }
      : { boardedAt: null, boardedBy: null },
    dependencies,
  );
}

/**
 * `Разпределение` marking a selection not aboard, as one change. Only this
 * way: boarding is marked one by one, by whoever sees them get on. Run it in
 * one unit of work: a registration outside the event fails the whole change.
 */
export async function markNotBoardedManyFn(
  payload: {
    eventId: string;
    registrationIds: string[];
    actor: string | null;
    at: Date;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics[]> {
  const out: ParticipantLogistics[] = [];
  for (const registrationId of new Set(payload.registrationIds)) {
    out.push(
      await setBoardingFn({ ...payload, registrationId, boarded: false }, dependencies),
    );
  }
  return out;
}

/** The hotel view's "ЩЕ ДОЙДЕ?" toggle. Not a registration cancellation. */
export function setAttendanceIntentFn(
  payload: {
    eventId: string;
    registrationId: string;
    willAttend: boolean;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  return writeState(payload, { willAttend: payload.willAttend }, dependencies);
}

/**
 * Badge handover at the admissioner's desk. Issuing a badge also marks the
 * participant arrived — you cannot collect one without being there — which is
 * why the two are set together rather than left to the caller to remember.
 */
export function issueBadgeFn(
  payload: {
    eventId: string;
    registrationId: string;
    issued: boolean;
    actor: string | null;
    at: Date;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  return writeState(
    payload,
    payload.issued
      ? {
          willAttend: true,
          badgeIssuedAt: payload.at,
          badgeIssuedBy: payload.actor,
          arrivedAt: payload.at,
          arrivedBy: payload.actor,
        }
      : { badgeIssuedAt: null, badgeIssuedBy: null },
    dependencies,
  );
}

/**
 * The participants table's call-status control. The caller sends the state it
 * wants (not "advance"), so concurrent clicks converge instead of racing.
 */
export function setCallStatusFn(
  payload: {
    eventId: string;
    registrationId: string;
    callStatus: CallStatus;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  return writeState(payload, { callStatus: payload.callStatus }, dependencies);
}

/** Staff note; `null` clears it. Only touches the note column. */
export function setStaffNoteFn(
  payload: {
    eventId: string;
    registrationId: string;
    note: string | null;
  },
  dependencies: LogisticsDeps,
): Promise<ParticipantLogistics> {
  return writeState(payload, { note: payload.note }, dependencies);
}

// --- Payments --------------------------------------------------------------

export function listPaymentsFn(
  payload: { eventId: string },
  dependencies: { participantPaymentRepository: ParticipantPaymentRepository },
): Promise<ParticipantPayment[]> {
  return dependencies.participantPaymentRepository.listByEvent(payload.eventId);
}

/** The caller sent a payment field their permissions do not cover. */
export class PaymentFieldAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Нямате права да записвате това плащане") {
    super(message);
  }
}

/** Refuses the request when it sends a payment field outside the caller's permissions. */
export function assertPaymentFieldsAllowed(
  input: SetParticipantPaymentBody,
  scopes: readonly string[],
): void {
  for (const field of Object.keys(PAYMENT_FIELD_PERMISSIONS) as (keyof SetParticipantPaymentBody)[]) {
    if (
      input[field] !== undefined &&
      !PAYMENT_FIELD_PERMISSIONS[field].some((permission) =>
        scopes.includes(permission),
      )
    ) {
      throw new PaymentFieldAccessError();
    }
  }
}

/**
 * Records how a fee was settled. Fields are independent so the escort can set
 * transport paid on the bus without touching what the desks recorded, and each
 * field is checked against its own permissions (`PAYMENT_FIELD_PERMISSIONS`):
 * a field outside the caller's set refuses the whole request.
 */
export async function setParticipantPaymentFn(
  payload: {
    eventId: string;
    registrationId: string;
    input: SetParticipantPaymentBody;
    actor: string | null;
    /** The caller's permissions. */
    scopes: readonly string[];
  },
  dependencies: {
    registrationRepository: RegistrationRepository;
    participantPaymentRepository: ParticipantPaymentRepository;
  },
): Promise<ParticipantPayment> {
  assertPaymentFieldsAllowed(payload.input, payload.scopes);
  await assertRegistrationInEvent(
    payload.eventId,
    payload.registrationId,
    dependencies,
  );
  return dependencies.participantPaymentRepository.upsertState({
    eventId: payload.eventId,
    registrationId: payload.registrationId,
    accommodationStatus: payload.input.accommodationStatus,
    transportAdvanceStatus: payload.input.transportAdvanceStatus,
    transportOnBusStatus: payload.input.transportOnBusStatus,
    recordedBy: payload.actor,
  });
}

/** Re-exported so views project status through the one canonical mapping. */
export { deriveArrivalStatus };
