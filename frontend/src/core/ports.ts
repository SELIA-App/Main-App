import type {
  CategoryDto,
  EventDto,
  EventParticipant,
  Principal,
  RegistrationDto,
  RegistrationForm,
  SchoolDto,
} from "./entities";

export interface CreateEventInput {
  name: string;
  slug: string;
  status?: EventDto["status"];
  startsAt: string;
  endsAt: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

export interface UpdateEventInput {
  name?: string;
  slug?: string;
  status?: EventDto["status"];
  startsAt?: string;
  endsAt?: string;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
}

export interface CreateCategoryInput {
  name: string;
  slug: string;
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
  listCategories(eventId: string): Promise<CategoryDto[]>;
  createCategory(
    eventId: string,
    input: CreateCategoryInput,
  ): Promise<CategoryDto>;
}

export interface SchoolGateway {
  list(region?: string): Promise<SchoolDto[]>;
}

export interface RegistrationGateway {
  register(eventId: string, form: RegistrationForm): Promise<RegistrationDto>;
  listParticipants(eventId: string): Promise<EventParticipant[]>;
}

export interface MeGateway {
  getPrincipal(): Promise<Principal>;
}
