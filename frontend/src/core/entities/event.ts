export type EventStatus = "draft" | "open" | "closed";

export interface EventDto {
  id: string;
  name: string;
  /** ≤10 characters; the accommodation console's top bar shows it. */
  shortName: string;
  slug: string;
  eventTypeId: string | null;
  status: EventStatus;
  startsAt: string | null;
  endsAt: string | null;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  currentPhaseId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const EVENT_STATUS_STYLES: Record<EventStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-brand-green",
  closed: "bg-destructive",
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Чернова",
  open: "Отворено",
  closed: "Затворено",
};

/**
 * What each of an event's four dates actually governs. Four bare datetime
 * pickers are indistinguishable to whoever sets an event up, so the same
 * wording is shown on the create/edit form and on the settings page.
 */
export const EVENT_DATE_HINTS = {
  startsAt: "Първият ден на самото състезание.",
  endsAt: "Последният ден на самото състезание.",
  registrationOpensAt:
    "От този момент участниците могат да се регистрират. Оставете празно, за да приемате регистрации веднага след отваряне на състезанието.",
  registrationClosesAt:
    "Последният момент, в който участник може да се регистрира. Оставете празно, за да няма краен срок.",
} as const;
