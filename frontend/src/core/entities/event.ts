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
