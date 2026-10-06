import {
  checkTransportOptions,
  DomainError,
  type CreateTransportOptionGroupBody,
  type TransportationOptions,
  type TransportOptionGroup,
  type TransportOptionGroupRepository,
  type UpdateTransportOptionGroup,
} from "../../core";

export class TransportOptionGroupNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Групата с опции за транспорт не е намерена") {
    super(message);
  }
}

/**
 * A registration's transport answers don't match the event's configured
 * questions (missing required answer, unknown group, choice not offered).
 * 400 with the per-group issues so the form can point at the right field.
 */
export class InvalidTransportOptionsError extends DomainError {
  readonly status = 400 as const;
  constructor(readonly issues: { groupId: string; message: string }[]) {
    super("Невалидни опции за транспорт");
  }
}

interface Dependencies {
  transportOptionGroupRepository: TransportOptionGroupRepository;
}

export function listTransportOptionGroupsFn(
  payload: { eventId: string },
  dependencies: Dependencies,
): Promise<TransportOptionGroup[]> {
  return dependencies.transportOptionGroupRepository.listByEvent(
    payload.eventId,
  );
}

export function createTransportOptionGroupFn(
  payload: { eventId: string; input: CreateTransportOptionGroupBody },
  dependencies: Dependencies,
): Promise<TransportOptionGroup> {
  return dependencies.transportOptionGroupRepository.create({
    eventId: payload.eventId,
    ...payload.input,
  });
}

export async function updateTransportOptionGroupFn(
  payload: { eventId: string; groupId: string; input: UpdateTransportOptionGroup },
  dependencies: Dependencies,
): Promise<TransportOptionGroup> {
  const { transportOptionGroupRepository } = dependencies;
  const existing = await transportOptionGroupRepository.get(payload.groupId);
  if (!existing || existing.eventId !== payload.eventId) {
    throw new TransportOptionGroupNotFoundError();
  }
  const updated = await transportOptionGroupRepository.update(
    payload.groupId,
    payload.input,
  );
  if (!updated) throw new TransportOptionGroupNotFoundError();
  return updated;
}

/**
 * Deleting a group does not touch existing registrations: their stored answer
 * simply becomes an orphan the UI shows by raw value. That is deliberate — the
 * staff still want to see what people answered even after a question changes.
 */
export async function deleteTransportOptionGroupFn(
  payload: { eventId: string; groupId: string },
  dependencies: Dependencies,
): Promise<void> {
  const existing = await dependencies.transportOptionGroupRepository.get(
    payload.groupId,
  );
  if (!existing || existing.eventId !== payload.eventId) {
    throw new TransportOptionGroupNotFoundError();
  }
  await dependencies.transportOptionGroupRepository.delete(payload.groupId);
}

/**
 * Guard for registration writes: loads the event's groups and throws
 * {@link InvalidTransportOptionsError} if the answers don't fit the route.
 */
export async function assertTransportOptionsFn(
  payload: {
    eventId: string;
    transportationType: string | null | undefined;
    transportationOptions: TransportationOptions | null | undefined;
    /** Off for staff edits: they may leave required questions unanswered. */
    enforceRequired?: boolean;
  },
  dependencies: Dependencies,
): Promise<void> {
  const groups = await dependencies.transportOptionGroupRepository.listByEvent(
    payload.eventId,
  );
  const issues = checkTransportOptions(
    groups,
    payload.transportationType,
    payload.transportationOptions,
    { enforceRequired: payload.enforceRequired ?? true },
  );
  if (issues.length > 0) throw new InvalidTransportOptionsError(issues);
}
