import { DomainError, type Event } from "../../core";

/**
 * Where "now" falls relative to an event's run (`startsAt`..`endsAt`,
 * inclusive). Jury scoring is only open while the event is `active`; an event
 * missing either date is never active.
 */
export type ScoringWindowState = "active" | "not_started" | "ended";

export function scoringWindowState(
  event: Pick<Event, "startsAt" | "endsAt">,
  now: Date,
): ScoringWindowState {
  if (!event.startsAt || now < event.startsAt) return "not_started";
  if (!event.endsAt || now > event.endsAt) return "ended";
  return "active";
}

/** Jury writes outside the event's run are refused. */
export class ScoringWindowClosedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Оценяването е възможно само по време на състезанието",
  ) {
    super(message);
  }
}

export function assertScoringWindowOpen(
  event: Pick<Event, "startsAt" | "endsAt"> | null,
  now: Date,
): void {
  if (!event || scoringWindowState(event, now) !== "active") {
    throw new ScoringWindowClosedError();
  }
}
