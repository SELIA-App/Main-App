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
  SubcategoryDto,
} from "@/core/entities";
import type {
  CategoryGateway,
  CreateCategoryInput,
  CreateEventInput,
  CreateEventTypeInput,
  CreateSubcategoryInput,
  EventGateway,
  EventTypeGateway,
  MeGateway,
  RegistrationGateway,
  SchoolGateway,
  ScoringGateway,
} from "@/core/ports";
import { ApiError, type ApiClient } from "./apiClient";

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
    async listOwnedCategories(eventId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(
          `/events/${eventId}/categories?scope=own`,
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
    async copyDefaultCategories(eventId) {
      return (
        await api.post<{ categories: CategoryDto[] }>(
          `/events/${eventId}/categories/copy-defaults`,
          {},
        )
      ).categories;
    },
  };
}

export function createEventTypeGateway(api: ApiClient): EventTypeGateway {
  return {
    async list() {
      return (await api.get<{ eventTypes: EventTypeDto[] }>("/event-types"))
        .eventTypes;
    },
    async create(input: CreateEventTypeInput) {
      return (await api.post<{ eventType: EventTypeDto }>("/event-types", input))
        .eventType;
    },
    async update(id, input) {
      return (
        await api.patch<{ eventType: EventTypeDto }>(`/event-types/${id}`, input)
      ).eventType;
    },
    async remove(id) {
      await api.del(`/event-types/${id}`);
    },
    async listCategories(typeId) {
      return (
        await api.get<{ categories: CategoryDto[] }>(
          `/event-types/${typeId}/categories`,
        )
      ).categories;
    },
    async createCategory(typeId, input: CreateCategoryInput) {
      return (
        await api.post<{ category: CategoryDto }>(
          `/event-types/${typeId}/categories`,
          input,
        )
      ).category;
    },
  };
}

export function createCategoryGateway(api: ApiClient): CategoryGateway {
  return {
    async update(id, input) {
      return (await api.patch<{ category: CategoryDto }>(`/categories/${id}`, input))
        .category;
    },
    async remove(id) {
      await api.del(`/categories/${id}`);
    },
    async listSubcategories(categoryId) {
      return (
        await api.get<{ subcategories: SubcategoryDto[] }>(
          `/categories/${categoryId}/subcategories`,
        )
      ).subcategories;
    },
    async createSubcategory(categoryId, input: CreateSubcategoryInput) {
      return (
        await api.post<{ subcategory: SubcategoryDto }>(
          `/categories/${categoryId}/subcategories`,
          input,
        )
      ).subcategory;
    },
    async updateSubcategory(id, input) {
      return (
        await api.patch<{ subcategory: SubcategoryDto }>(
          `/subcategories/${id}`,
          input,
        )
      ).subcategory;
    },
    async removeSubcategory(id) {
      await api.del(`/subcategories/${id}`);
    },
  };
}

export function createSchoolGateway(api: ApiClient): SchoolGateway {
  return {
    async list(region) {
      const qs = region ? `?region=${encodeURIComponent(region)}` : "";
      return (await api.get<{ schools: SchoolDto[] }>(`/schools${qs}`)).schools;
    },
    async listByCity(city) {
      return (
        await api.get<{ schools: SchoolDto[] }>(
          `/schools?city=${encodeURIComponent(city)}`,
        )
      ).schools;
    },
    async listCities() {
      return (await api.get<{ cities: SchoolCityDto[] }>("/schools/cities"))
        .cities;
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
    async getMine(eventId) {
      try {
        return (
          await api.get<{ registration: RegistrationDto }>(
            `/events/${eventId}/registrations/me`,
          )
        ).registration;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async updateMine(eventId, input) {
      return (
        await api.patch<{ registration: RegistrationDto }>(
          `/events/${eventId}/registrations/me`,
          input,
        )
      ).registration;
    },
    async cancelMine(eventId) {
      await api.del(`/events/${eventId}/registrations/me`);
    },
    async adminUpdate(id, input) {
      return (
        await api.patch<{ registration: RegistrationDto }>(
          `/registrations/${id}`,
          input,
        )
      ).registration;
    },
  };
}

export function createScoringGateway(api: ApiClient): ScoringGateway {
  return {
    async getContext(registrationId) {
      return await api.get<ScoringContextDto>(
        `/registrations/${registrationId}/scoring`,
      );
    },
    async submit(registrationId, scores: ScoreInput[]) {
      await api.post(`/registrations/${registrationId}/scores`, { scores });
    },
    async finish(registrationId) {
      await api.post(`/registrations/${registrationId}/scores/finish`, {});
    },
  };
}

export function createMeGateway(api: ApiClient): MeGateway {
  return {
    async getPrincipal() {
      return (await api.get<{ principal: Principal }>("/me")).principal;
    },
    async getProfile() {
      try {
        return (
          await api.get<{ profile: ParticipantProfileDto }>("/me/profile")
        ).profile;
      } catch (error) {
        // No profile resolvable (e.g. directory unavailable) — degrade gracefully.
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  };
}
