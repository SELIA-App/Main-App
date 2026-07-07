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
  me: ["me"] as const,
  myProfile: ["me", "profile"] as const,
};
