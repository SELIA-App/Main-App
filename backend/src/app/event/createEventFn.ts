import {
  DomainError,
  type Category,
  type CategoryLabelRepository,
  type CategoryRepository,
  type CreateEventBody,
  type CriterionRepository,
  type Event,
  type EventHotelRepository,
  type EventRepository,
  type EventScoringConfigRepository,
  type EventTypeRepository,
  type ParticipationRepository,
  type PhaseRepository,
  type RegistrationRepository,
  type RoomRepository,
  type ScoreRepository,
  type SubcategoryRepository,
} from "../../core";
import { copyEventHotelsFn } from "../accommodation/copyEventHotelsFn";
import {
  copiedCategorySettings,
  remapRequiredCategory,
} from "../category/copyCategorySettings";
import { copyScoringConfigFn } from "../scoring/copyScoringConfigFn";

export class EventTypeNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor(message = "Избраният вид състезание не съществува") {
    super(message);
  }
}

/** Another event already uses the requested slug. */
export class EventSlugTakenError extends DomainError {
  readonly status = 409 as const;
  constructor(slug: string) {
    super(`Краткият адрес „${slug}“ вече се използва от друго събитие`);
  }
}

/** An event named as a copy source does not exist. */
export class CopySourceEventNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor(message = "Състезанието, от което се копира, не съществува") {
    super(message);
  }
}

interface Dependencies {
  eventRepository: EventRepository;
  eventTypeRepository: EventTypeRepository;
  categoryRepository: CategoryRepository;
  categoryLabelRepository: CategoryLabelRepository;
  participationRepository: Pick<ParticipationRepository, "getAll">;
  subcategoryRepository: SubcategoryRepository;
  eventHotelRepository: EventHotelRepository;
  roomRepository: RoomRepository;
  phaseRepository: PhaseRepository;
  criterionRepository: CriterionRepository;
  eventScoringConfigRepository: EventScoringConfigRepository;
  scoreRepository: ScoreRepository;
  registrationRepository: Pick<RegistrationRepository, "listByEvent">;
}

/**
 * Creates an event. The slug is generated from the name (unique across events),
 * so callers never supply it. An unknown event type is rejected with 400 rather
 * than surfacing as a foreign-key 500.
 *
 * For a typed event, categories and subcategories (grade groups) are deep-copied
 * from the event type into event-owned rows, making the event configuration
 * independent of the template.
 *
 * Hotel inventory and scoring setup are copied only from the events the caller
 * names (`copyHotelsFromEventId`, `copyScoringFromEventId`) — independently, so
 * they may come from different events. Nothing is copied implicitly.
 *
 * This is a multi-write use case and must be called through UnitOfWork.
 */
export async function createEventFn(
  payload: CreateEventBody,
  dependencies: Dependencies,
): Promise<Event> {
  const { copyHotelsFromEventId, copyScoringFromEventId, ...eventInput } =
    payload;
  const {
    eventRepository,
    eventTypeRepository,
    categoryRepository,
    categoryLabelRepository,
    subcategoryRepository,
    criterionRepository
  } = dependencies;

  if (eventInput.eventTypeId) {
    const type = await eventTypeRepository.get(eventInput.eventTypeId);
    if (!type) {
      throw new EventTypeNotFoundError();
    }
  }

  for (const sourceId of [copyHotelsFromEventId, copyScoringFromEventId]) {
    if (sourceId && !(await eventRepository.get(sourceId))) {
      throw new CopySourceEventNotFoundError();
    }
  }

  if (await eventRepository.findBySlug(eventInput.slug)) {
    throw new EventSlugTakenError(eventInput.slug);
  }

  const event = await eventRepository.create(eventInput);

  if (eventInput.eventTypeId) {
    const templates = await categoryRepository.listByEventType(
      eventInput.eventTypeId,
    );
    // Template id → the event's copy, to point "requires" settings at copies.
    const copyOf = new Map<string, Category>();
    for (const template of templates) {
      const categoryCopy = await categoryRepository.create({
        eventId: event.id,
        eventTypeId: null,
        name: template.name,
        slug: template.slug,
        ...copiedCategorySettings(template),
      });
      copyOf.set(template.id, categoryCopy);

      // The template's labels („Етикети“) come along, in their order.
      const labels = await categoryLabelRepository.listByCategory(template.id);
      for (const label of labels) {
        await categoryLabelRepository.create({
          categoryId: categoryCopy.id,
          name: label.name,
          sortOrder: label.sortOrder,
        });
      }

      const groups = await subcategoryRepository.listByCategory(template.id);
      for (const group of groups) {
        await subcategoryRepository.create({
          categoryId: categoryCopy.id,
          name: group.name,
          minGrade: group.minGrade,
          maxGrade: group.maxGrade,
        });
      }

      if (!copyScoringFromEventId) {
        const criteria = await criterionRepository.listByEventCategory(null, template.id);
        for (const criterion of criteria) {
          await criterionRepository.create({
            eventId: event.id,
            categoryId: categoryCopy.id,
            name: criterion.name,
            maxPoints: criterion.maxPoints,
            isAutomatic: criterion.isAutomatic,
            position: criterion.position
          });
        }
      }
    }
    for (const template of templates) {
      await remapRequiredCategory(
        template,
        copyOf.get(template.id)!,
        copyOf,
        categoryRepository,
      );
    }
  }

  if (copyHotelsFromEventId) {
    await copyEventHotelsFn(
      { sourceEventId: copyHotelsFromEventId, targetEventId: event.id },
      dependencies,
    );
  }

  if (copyScoringFromEventId) {
    await copyScoringConfigFn(
      { sourceEventId: copyScoringFromEventId, targetEventId: event.id },
      dependencies,
    );
  }

  return event;
}
