import type {
  AdditionalCategoryChangeDto,
  LiveChangesDto,
  ParticipationDto,
} from "../../entities";

/** A person's participations: `scoring:admin|coordinator`, `events:admin` or the Registry. */
export interface ParticipationsGateway {
  /** Main first, and the categories that can be added to the person. */
  list(
    eventId: string,
    registrationId: string,
  ): Promise<{
    participations: ParticipationDto[];
    offeredCategories: { id: string; name: string }[];
  }>;
  /** `GET /events/:eventId/additional-categories/changes?since=`: only the rows changed since. */
  changes(
    eventId: string,
    since?: string,
  ): Promise<LiveChangesDto<AdditionalCategoryChangeDto>>;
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
