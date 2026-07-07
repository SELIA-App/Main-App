import type {
  CreateEventScoringConfigInput,
  EventScoringConfig,
  EventScoringConfigRepository,
} from "../../core";

interface Deps {
  eventScoringConfigRepository: EventScoringConfigRepository;
}

export function listScoringConfigsFn(
  payload: { eventId: string },
  { eventScoringConfigRepository }: Deps,
): Promise<EventScoringConfig[]> {
  return eventScoringConfigRepository.listByEvent(payload.eventId);
}

/**
 * Create or replace the scoring settings for an exact scope
 * (event + category [+ subcategory]). One config per scope.
 */
export async function upsertScoringConfigFn(
  input: CreateEventScoringConfigInput,
  { eventScoringConfigRepository }: Deps,
): Promise<EventScoringConfig> {
  const subcategoryId = input.subcategoryId ?? null;
  const existing = await eventScoringConfigRepository.findScope(
    input.eventId,
    input.categoryId,
    subcategoryId,
  );
  if (existing) {
    const updated = await eventScoringConfigRepository.update(existing.id, {
      pointStep: input.pointStep,
      maxExaminers: input.maxExaminers,
      topN: input.topN ?? null,
    });
    return updated ?? existing;
  }
  return eventScoringConfigRepository.create(input);
}
