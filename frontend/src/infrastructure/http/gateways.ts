import type {
  CategoryDto,
  EventDto,
  EventParticipant,
  Principal,
  RegistrationDto,
  RegistrationForm,
  SchoolDto,
} from "@/core/entities";
import type {
  CreateCategoryInput,
  CreateEventInput,
  EventGateway,
  MeGateway,
  RegistrationGateway,
  SchoolGateway,
} from "@/core/ports";
import type { ApiClient } from "./apiClient";

export function createEventGateway(api: ApiClient): EventGateway {
  return {
    async list() {
      return (await api.get<{ events: EventDto[] }>("/events")).events;
    },
    async listAll() {
      return (await api.get<{ events: EventDto[] }>("/admin/events")).events;
    },
    async get(id) {
      return (await api.get<{ event: EventDto }>(`/events/${id}`)).event;
    },
    async create(input: CreateEventInput) {
      return (await api.post<{ event: EventDto }>("/events", input)).event;
    },
    async update(id, input) {
      return (await api.patch<{ event: EventDto }>(`/events/${id}`, input)).event;
    },
    async remove(id) {
      await api.del(`/events/${id}`);
    },
    async listCategories(eventId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(
          `/events/${eventId}/categories`,
        )
      ).categories;
    },
    async createCategory(eventId, input: CreateCategoryInput) {
      return (
        await api.post<{ category: CategoryDto }>(
          `/events/${eventId}/categories`,
          input,
        )
      ).category;
    },
  };
}

export function createSchoolGateway(api: ApiClient): SchoolGateway {
  return {
    async list(region) {
      const qs = region ? `?region=${encodeURIComponent(region)}` : "";
      return (await api.get<{ schools: SchoolDto[] }>(`/schools${qs}`)).schools;
    },
  };
}

export function createRegistrationGateway(api: ApiClient): RegistrationGateway {
  return {
    async register(eventId, form: RegistrationForm) {
      return (
        await api.post<{ registration: RegistrationDto }>(
          `/events/${eventId}/registrations`,
          form,
        )
      ).registration;
    },
    async listParticipants(eventId) {
      return (
        await api.get<{ participants: EventParticipant[] }>(
          `/events/${eventId}/participants`,
        )
      ).participants;
    },
  };
}

export function createMeGateway(api: ApiClient): MeGateway {
  return {
    async getPrincipal() {
      return (await api.get<{ principal: Principal }>("/me")).principal;
    },
  };
}
