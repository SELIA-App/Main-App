import type { ParticipationDto } from "../../entities";

/** A person's participations: `scoring:admin|coordinator` or `events:admin`. */
export interface ParticipationsGateway {
  /** Main first. */
  list(eventId: string, registrationId: string): Promise<ParticipationDto[]>;
  /** Adds an additional category; the server answers 409 with a reason in Bulgarian. */
  add(
    eventId: string,
    registrationId: string,
    categoryId: string,
  ): Promise<ParticipationDto>;
  /** Removes an additional participation together with its scores. */
  remove(
    eventId: string,
    registrationId: string,
    participationId: string,
  ): Promise<void>;
}
