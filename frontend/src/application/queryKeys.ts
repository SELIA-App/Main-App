export const qk = {
  events: ["events"] as const,
  event: (id: string) => ["events", id] as const,
  categories: (eventId: string) => ["events", eventId, "categories"] as const,
  eventTypes: ["event-types"] as const,
  typeCategories: (typeId: string) =>
    ["event-types", typeId, "categories"] as const,
  subcategories: (categoryId: string) =>
    ["categories", categoryId, "subcategories"] as const,
  schools: (region?: string) => ["schools", region ?? "all"] as const,
  participants: (eventId: string) =>
    ["events", eventId, "participants"] as const,
  myRegistration: (eventId: string) =>
    ["events", eventId, "registration", "me"] as const,
  me: ["me"] as const,
};
