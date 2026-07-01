export const qk = {
  events: ["events"] as const,
  event: (id: string) => ["events", id] as const,
  categories: (eventId: string) => ["events", eventId, "categories"] as const,
  schools: (region?: string) => ["schools", region ?? "all"] as const,
  participants: (eventId: string) =>
    ["events", eventId, "participants"] as const,
  me: ["me"] as const,
};
