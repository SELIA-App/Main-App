export const qk = {
  events: ["events"] as const,
  event: (id: string) => ["events", id] as const,
  categories: (eventId: string) => ["events", eventId, "categories"] as const,
  ownedCategories: (eventId: string) =>
    ["events", eventId, "categories", "own"] as const,
  eventTypes: ["event-types"] as const,
  typeCategories: (typeId: string) =>
    ["event-types", typeId, "categories"] as const,
  subcategories: (categoryId: string) =>
    ["categories", categoryId, "subcategories"] as const,
  schools: (region?: string) => ["schools", region ?? "all"] as const,
  schoolsByCity: (city: string) => ["schools", "city", city] as const,
  schoolCities: ["schools", "cities"] as const,
  participants: (eventId: string) =>
    ["events", eventId, "participants"] as const,
  myRegistration: (eventId: string) =>
    ["events", eventId, "registration", "me"] as const,
  scoringContext: (registrationId: string) =>
    ["registrations", registrationId, "scoring"] as const,
  scoringQueue: ["me", "scoring-queue"] as const,
  judges: ["judges"] as const,
  jury: (eventId: string) => ["events", eventId, "jury"] as const,
  scoringConfigs: (eventId: string) =>
    ["events", eventId, "scoring-config"] as const,
  phases: (eventId: string) => ["events", eventId, "phases"] as const,
  categoryResults: (eventId: string, categoryId: string) =>
    ["events", eventId, "results", "category", categoryId] as const,
  subcategoryResults: (eventId: string, subcategoryId: string) =>
    ["events", eventId, "results", "subcategory", subcategoryId] as const,
  me: ["me"] as const,
  myProfile: ["me", "profile"] as const,
  account: ["account"] as const,
  accountCenter: ["account", "center-config"] as const,
  socialConnectors: ["account", "social-connectors"] as const,
};
