export type EventStatus = "draft" | "open" | "closed";

export interface EventDto {
  id: string;
  name: string;
  slug: string;
  eventTypeId: string | null;
  status: EventStatus;
  startsAt: string | null;
  endsAt: string | null;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const EVENT_STATUS_STYLES: Record<EventStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-brand-green",
  closed: "bg-destructive",
};

/**
 * What each of an event's four dates actually governs. Four bare datetime
 * pickers are indistinguishable to whoever sets an event up, so the same
 * wording is shown on the create/edit form and on the settings page.
 */
export const EVENT_DATE_HINTS = {
  startsAt: "First day of the competition itself.",
  endsAt: "Last day of the competition itself.",
  registrationOpensAt:
    "Participants can start registering. Leave empty to accept registrations as soon as the event is open.",
  registrationClosesAt:
    "Last moment a participant can register. Leave empty for no deadline.",
} as const;
