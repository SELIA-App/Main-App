import type {
  CategoryDto,
  EventDto,
  EventParticipant,
  EventTypeDto,
  ParticipantProfileDto,
  Principal,
  RegistrationDto,
  RegistrationForm,
  SchoolCityDto,
  SchoolDto,
  ScoreInput,
  ScoringContextDto,
  ScoreTemplate,
  SubcategoryDto,
} from "./entities";

export interface CreateEventInput {
  name: string;
  eventTypeId?: string | null;
  status?: EventDto["status"];
  startsAt: string;
  endsAt: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

export interface UpdateEventInput {
  name?: string;
  eventTypeId?: string | null;
  status?: EventDto["status"];
  startsAt?: string;
  endsAt?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

export interface CreateEventTypeInput {
  name: string;
}
export interface UpdateEventTypeInput {
  name?: string;
}

export interface CreateCategoryInput {
  name: string;
  scoreTemplate?: ScoreTemplate | null;
}
export interface UpdateCategoryInput {
  name?: string;
  scoreTemplate?: ScoreTemplate | null;
}

export interface CreateSubcategoryInput {
  name: string;
  minGrade?: number | null;
  maxGrade?: number | null;
}
export interface UpdateSubcategoryInput {
  name?: string;
  minGrade?: number | null;
  maxGrade?: number | null;
}

export interface AdminRegistrationUpdate {
  status?: RegistrationDto["status"];
  attended?: boolean;
}

/** Returns a bearer access token for the API resource, or undefined if signed out. */
export type TokenProvider = () => Promise<string | undefined>;

export interface EventGateway {
  /** Public catalog: open events. */
  list(): Promise<EventDto[]>;
  /** Admin: all events regardless of status (requires manage:events). */
  listAll(): Promise<EventDto[]>;
  get(id: string): Promise<EventDto>;
  create(input: CreateEventInput): Promise<EventDto>;
  update(id: string, input: UpdateEventInput): Promise<EventDto>;
  remove(id: string): Promise<void>;
  /** Categories available for an event (its own, else resolved via its type). */
  listCategories(eventId: string): Promise<CategoryDto[]>;
  /** Only the event's OWN categories — empty means "using type defaults". */
  listOwnedCategories(eventId: string): Promise<CategoryDto[]>;
  /** Create a category owned by this event. */
  createCategory(
    eventId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto>;
  /** Materialize the event's categories from its type's defaults. */
  copyDefaultCategories(eventId: string): Promise<CategoryDto[]>;
}

export interface EventTypeGateway {
  list(): Promise<EventTypeDto[]>;
  create(input: CreateEventTypeInput): Promise<EventTypeDto>;
  update(id: string, input: UpdateEventTypeInput): Promise<EventTypeDto>;
  remove(id: string): Promise<void>;
  listCategories(typeId: string): Promise<CategoryDto[]>;
  createCategory(
    typeId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto>;
}

export interface CategoryGateway {
  update(id: string, input: UpdateCategoryInput): Promise<CategoryDto>;
  remove(id: string): Promise<void>;
  listSubcategories(categoryId: string): Promise<SubcategoryDto[]>;
  createSubcategory(
    categoryId: string,
    input: CreateSubcategoryInput,
  ): Promise<SubcategoryDto>;
  updateSubcategory(
    id: string,
    input: UpdateSubcategoryInput,
  ): Promise<SubcategoryDto>;
  removeSubcategory(id: string): Promise<void>;
}

export interface SchoolGateway {
  list(region?: string): Promise<SchoolDto[]>;
  listByCity(city: string): Promise<SchoolDto[]>;
  listCities(): Promise<SchoolCityDto[]>;
}

export interface RegistrationGateway {
  register(eventId: string, form: RegistrationForm): Promise<RegistrationDto>;
  listParticipants(eventId: string): Promise<EventParticipant[]>;
  getMine(eventId: string): Promise<RegistrationDto | null>;
  updateMine(
    eventId: string,
    input: Partial<RegistrationForm>,
  ): Promise<RegistrationDto>;
  cancelMine(eventId: string): Promise<void>;
  adminUpdate(
    id: string,
    input: AdminRegistrationUpdate,
  ): Promise<RegistrationDto>;
}

export interface ScoringGateway {
  /** The jury member's scoring context for one registration. */
  getContext(registrationId: string): Promise<ScoringContextDto>;
  /** Save per-criterion values as a draft. */
  submit(registrationId: string, scores: ScoreInput[]): Promise<void>;
  /** Mark the caller's scoring of this registration complete. */
  finish(registrationId: string): Promise<void>;
}

export interface MeGateway {
  getPrincipal(): Promise<Principal>;
  /** Logto profile of the caller; null if not resolvable. */
  getProfile(): Promise<ParticipantProfileDto | null>;
}
