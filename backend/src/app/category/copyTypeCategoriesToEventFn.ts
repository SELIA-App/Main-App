import type {
  Category,
  CategoryRepository,
  EventRepository,
  SubcategoryRepository,
} from "../../core";

export class EventTypeRequiredError extends Error {
  constructor(message = "Event has no type to copy categories from") {
    super(message);
    this.name = "EventTypeRequiredError";
  }
}

export class AlreadyCustomizedError extends Error {
  constructor(message = "Event already has its own categories") {
    super(message);
    this.name = "AlreadyCustomizedError";
  }
}

interface Payload {
  eventId: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
}

/**
 * Materializes an event's categories from its type's default templates: deep
 * copies each template category (and its grade groups) into event-owned rows.
 * After this the event is "customized" — edits stay event-local. Refuses if the
 * event has no type, or already owns categories.
 */
export async function copyTypeCategoriesToEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  const { eventRepository, categoryRepository, subcategoryRepository } =
    dependencies;

  const event = await eventRepository.get(payload.eventId);
  if (!event?.eventTypeId) {
    throw new EventTypeRequiredError();
  }

  const existing = await categoryRepository.listByEvent(payload.eventId);
  if (existing.length > 0) {
    throw new AlreadyCustomizedError();
  }

  const templates = await categoryRepository.listByEventType(event.eventTypeId);

  const created: Category[] = [];
  for (const template of templates) {
    const copy = await categoryRepository.create({
      eventId: payload.eventId,
      name: template.name,
      slug: template.slug,
      scoreTemplate: template.scoreTemplate,
    });
    created.push(copy);

    const groups = await subcategoryRepository.listByCategory(template.id);
    for (const group of groups) {
      await subcategoryRepository.create({
        categoryId: copy.id,
        name: group.name,
        minGrade: group.minGrade,
        maxGrade: group.maxGrade,
      });
    }
  }

  return created;
}
