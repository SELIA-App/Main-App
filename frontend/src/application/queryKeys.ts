import type { LogtoNotificationFilter } from "@/core/entities";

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
  schoolsQuery: (query?: {
    region?: string;
    city?: string;
    type?: string;
    search?: string;
    status?: string;
  }) => ["schools", "query", query ?? {}] as const,
  schoolTypes: ["schools", "types"] as const,
  schoolsByCity: (city: string, includeId?: string) =>
    ["schools", "city", city, includeId ?? null] as const,
  schoolCities: ["schools", "cities"] as const,
  participants: (eventId: string) =>
    ["events", eventId, "participants"] as const,
  /** The raw participant list rows (field groups), as the scoring pages read it. */
  participantRows: (eventId: string) =>
    ["events", eventId, "participant-rows"] as const,
  /** The same rows with cancelled registrations (`events:admin`); invalidated with `participantRows`. */
  participantRowsWithCancelled: (eventId: string) =>
    ["events", eventId, "participant-rows", "with-cancelled"] as const,
  participantGroups: (eventId: string, categoryId: string) =>
    ["events", eventId, "participant-groups", categoryId] as const,
  participations: (eventId: string, registrationId: string) =>
    ["events", eventId, "participations", registrationId] as const,
  turnIns: (eventId: string) => ["events", eventId, "turn-ins"] as const,
  myRegistration: (eventId: string) =>
    ["events", eventId, "registration", "me"] as const,
  myRegistrations: ["me", "registrations"] as const,
  scoringContext: (registrationId: string, categoryId?: string) =>
    categoryId
      ? (["registrations", registrationId, "scoring", categoryId] as const)
      : (["registrations", registrationId, "scoring"] as const),
  scoringOverview: (eventId: string) =>
    ["scoring", "overview", eventId] as const,
  /** Prefix of every board, to refresh them all after a score/turn-in change. */
  scoringBoards: ["scoring", "board"] as const,
  scoringBoard: (
    eventId: string,
    categoryId: string,
    subcategoryId: string | null,
  ) => ["scoring", "board", eventId, categoryId, subcategoryId] as const,
  judges: ["judges"] as const,
  jury: (eventId: string) => ["events", eventId, "jury"] as const,
  scoringConfigs: (eventId: string) =>
    ["events", eventId, "scoring-config"] as const,
  phases: (eventId: string) => ["events", eventId, "phases"] as const,
  categoryResults: (eventId: string, categoryId: string) =>
    ["events", eventId, "results", "category", categoryId] as const,
  protocolWarnings: (eventId: string) => ["events", eventId, "protocol-warnings"] as const,
  subcategoryResults: (eventId: string, subcategoryId: string) =>
    ["events", eventId, "results", "subcategory", subcategoryId] as const,
  schedule: (eventId: string) => ["events", eventId, "schedule"] as const,
  team: (eventId: string) => ["events", eventId, "team"] as const,
  scheduleEntryHistory: (eventId: string, entryId: string) =>
    ["events", eventId, "schedule", "history", entryId] as const,
  scheduleMyTasks: (eventId: string) =>
    ["events", eventId, "schedule", "my-tasks"] as const,
  scheduleLocations: (eventId: string) =>
    ["events", eventId, "schedule", "locations"] as const,
  scheduleCopySource: (eventId: string, sourceEventId: string) =>
    ["events", eventId, "schedule", "copy-source", sourceEventId] as const,
  me: ["me"] as const,
  portalSchedule: (eventId: string) =>
    ["me", "events", eventId, "schedule"] as const,
  health: ["health"] as const,
  myParticipantCode: ["me", "participant-code"] as const,
  myProfile: ["me", "profile"] as const,
  account: ["account"] as const,
  accountLinking: ["account", "linking-options"] as const,
  emptyAccounts: ["accounts", "empty"] as const,
  roleAccounts: ["accounts", "with-roles"] as const,
  /** Work declarations and their signers; the team pages show them too. */
  workDeclarations: ["work-declarations"] as const,
  workDeclarationSigners: ["work-declarations", "signers"] as const,
  hotelCatalog: ["hotels"] as const,
  accommodationParticipants: (eventId: string) =>
    ["events", eventId, "accommodation", "participants"] as const,
  accommodationBoard: (eventId: string) =>
    ["events", eventId, "accommodation", "board"] as const,
  accommodationHotelBoard: (eventId: string, eventHotelId: string) =>
    ["events", eventId, "accommodation", "board", eventHotelId] as const,
  accommodationRooms: (eventId: string, eventHotelId: string) =>
    ["events", eventId, "hotels", eventHotelId, "rooms"] as const,
  eventHotels: (eventId: string) => ["events", eventId, "hotels"] as const,
  buses: (eventId: string) => ["events", eventId, "buses"] as const,
  transportOptions: (eventId: string) =>
    ["events", eventId, "transport-options"] as const,
  travelGroups: (eventId: string) =>
    ["events", eventId, "travel-groups"] as const,
  placementRuns: (eventId: string) =>
    ["events", eventId, "accommodation", "placement-runs"] as const,
  exportSchema: (eventId: string) =>
    ["events", eventId, "export", "participants", "schema"] as const,
  auditLog: (filter: {
    eventId?: string;
    noEvent?: boolean;
    module?: string;
    registrationId?: string;
    actorSubject?: string;
    actions?: string[];
    from?: string;
    to?: string;
  }) =>
    [
      "audit-log",
      filter.eventId ?? "all",
      filter.noEvent ? "no-event" : "any",
      filter.module ?? "all",
      filter.registrationId ?? "all",
      filter.actorSubject ?? "all",
      filter.actions?.join("|") ?? "all",
      filter.from ?? "all",
      filter.to ?? "all",
    ] as const,
  logtoNotifications: (filter: LogtoNotificationFilter) =>
    [
      "logto-notifications",
      filter.q ?? "all",
      filter.surface ?? "all",
      filter.handler?.join("|") ?? "all",
      filter.trigger?.join("|") ?? "all",
      filter.outcome?.join("|") ?? "all",
      filter.from ?? "all",
      filter.to ?? "all",
    ] as const,
  auditActors: (eventId: string | undefined) =>
    ["audit-log", "actors", eventId ?? "all"] as const,
};
