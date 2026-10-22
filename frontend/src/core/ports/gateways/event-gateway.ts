import type {
  CategoryDto,
  EventDto,
  TransportOptionGroupDto,
  TransportOptionGroupInput,
} from "../../entities";
import type { CreateCategoryInput } from "./category-gateway";

export interface CreateEventInput {
  name: string;
  /** ≤10 characters; the accommodation console's top bar shows it. */
  shortName: string;
  /** Admin-chosen; see `eventSlugSchema` in `@/lib/slug`. */
  slug: string;
  eventTypeId?: string | null;
  status?: EventDto["status"];
  startsAt: string;
  endsAt: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  /** Clone hotels, capacities and rooms from this event (needs accommodation:admin). */
  copyHotelsFromEventId?: string | null;
  /** Clone phases, criteria and scoring config from this event. */
  copyScoringFromEventId?: string | null;
}

export interface UpdateEventInput {
  name?: string;
  /** Changes only when sent; can't be blanked. */
  shortName?: string;
  /** Changes only when sent — renaming the event keeps it. */
  slug?: string;
  status?: EventDto["status"];
  startsAt?: string;
  endsAt?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  /** Null clears the selected scoring phase. */
  currentPhaseId?: string | null;
}

/** Confirmation data required before an event can be permanently deleted. */
export interface DeleteEventInput {
  confirmationName: string;
  deletionReason: string;
}

export interface EventGateway {
  /** Public catalog: open events. */
  list(): Promise<EventDto[]>;
  /** Admin: all events regardless of status (any backoffice permission). */
  listAll(): Promise<EventDto[]>;
  get(id: string): Promise<EventDto>;
  create(input: CreateEventInput): Promise<EventDto>;
  update(id: string, input: UpdateEventInput): Promise<EventDto>;
  remove(id: string, input: DeleteEventInput): Promise<void>;
  /** Categories available for an event (its own, else resolved via its type). */
  listCategories(eventId: string): Promise<CategoryDto[]>;
  /** Only the event's OWN categories — empty means "using type defaults". */
  listOwnedCategories(eventId: string): Promise<CategoryDto[]>;
  /** Create a category owned by this event. */
  createCategory(
    eventId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto>;

  /** Public: the event's transport questions, ordered by route then sortOrder. */
  listTransportOptions(eventId: string): Promise<TransportOptionGroupDto[]>;
  createTransportOption(
    eventId: string,
    input: TransportOptionGroupInput,
  ): Promise<TransportOptionGroupDto>;
  updateTransportOption(
    eventId: string,
    groupId: string,
    input: Partial<TransportOptionGroupInput>,
  ): Promise<TransportOptionGroupDto>;
  deleteTransportOption(eventId: string, groupId: string): Promise<void>;
}
