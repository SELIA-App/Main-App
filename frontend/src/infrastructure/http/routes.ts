/**
 * The single source of truth for the registration API's endpoint paths (relative
 * to the `/api` base the {@link ApiClient} is configured with). Gateways build
 * requests from these instead of scattering URL string literals.
 */
export const apiRoutes = {
  events: {
    list: "/events",
    all: "/admin/events",
    byId: (id: string) => `/events/${id}`,
    categories: (eventId: string) => `/events/${eventId}/categories`,
    ownedCategories: (eventId: string) =>
      `/events/${eventId}/categories?scope=own`,
    copyDefaultCategories: (eventId: string) =>
      `/events/${eventId}/categories/copy-defaults`,
  },
  eventTypes: {
    list: "/event-types",
    byId: (id: string) => `/event-types/${id}`,
    categories: (typeId: string) => `/event-types/${typeId}/categories`,
  },
  categories: {
    byId: (id: string) => `/categories/${id}`,
    subcategories: (categoryId: string) =>
      `/categories/${categoryId}/subcategories`,
  },
  subcategories: {
    byId: (id: string) => `/subcategories/${id}`,
  },
  schools: {
    list: "/schools",
    byRegion: (region: string) =>
      `/schools?region=${encodeURIComponent(region)}`,
    byCity: (city: string) => `/schools?city=${encodeURIComponent(city)}`,
    cities: "/schools/cities",
  },
  registrations: {
    forEvent: (eventId: string) => `/events/${eventId}/registrations`,
    mine: (eventId: string) => `/events/${eventId}/registrations/me`,
    participants: (eventId: string) => `/events/${eventId}/participants`,
    byId: (id: string) => `/registrations/${id}`,
  },
  scoring: {
    context: (registrationId: string) =>
      `/registrations/${registrationId}/scoring`,
    scores: (registrationId: string) =>
      `/registrations/${registrationId}/scores`,
    finishScores: (registrationId: string) =>
      `/registrations/${registrationId}/scores/finish`,
    queue: "/me/scoring-queue",
  },
  scoringAdmin: {
    judges: "/judges",
    jury: (eventId: string) => `/events/${eventId}/jury`,
    juryById: (id: string) => `/jury/${id}`,
    config: (eventId: string) => `/events/${eventId}/scoring-config`,
    phases: (eventId: string) => `/events/${eventId}/phases`,
    phaseById: (id: string) => `/phases/${id}`,
  },
  scoringResults: {
    category: (eventId: string, categoryId: string) =>
      `/events/${eventId}/categories/${categoryId}/results`,
    subcategory: (eventId: string, subcategoryId: string) =>
      `/events/${eventId}/subcategories/${subcategoryId}/results`,
  },
  me: {
    principal: "/me",
    profile: "/me/profile",
    accountLinking: "/me/account/linking",
  },
} as const;
