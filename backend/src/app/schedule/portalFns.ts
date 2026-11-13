import type {
  ParticipationRole,
  PortalSchedule,
  Registration,
  RegistrationRepository,
  ScheduleAudience,
} from "../../core";
import { ScheduleNotAvailableError } from "./errors";
import { projectSchedule } from "./projection";
import type { ScheduleDependencies } from "./scheduleFns";
import { loadScheduleSnapshot } from "./snapshot";

export interface PortalScheduleDependencies extends ScheduleDependencies {
  registrationRepository: RegistrationRepository;
}

/** The Audience a participation role reads the Schedule as. */
const AUDIENCE_OF_ROLE: Record<ParticipationRole, ScheduleAudience> = {
  student: "students",
  teacher: "teachers",
  director: "teachers",
  parent: "parents",
  chaperone: "chaperones",
  driver: "chaperones",
};

const isActive = (registration: Registration) =>
  registration.status !== "cancelled_by_participant" &&
  registration.status !== "cancelled_by_admin";

/** The distinct Audiences of the caller's non-cancelled registrations. */
export function audiencesOf(
  registrations: readonly Registration[],
): ScheduleAudience[] {
  return [
    ...new Set(
      registrations
        .filter(isActive)
        .map((registration) => AUDIENCE_OF_ROLE[registration.participationRole]),
    ),
  ];
}

/**
 * The Audiences an `events:admin` reads the Portal as, registered or not:
 * those of teachers and directors (`teachers`) and of chaperones and drivers
 * (`chaperones`).
 */
const EVENT_ADMIN_AUDIENCES: ScheduleAudience[] = ["teachers", "chaperones"];

/**
 * The Portal's Schedule for a participant: "Моята програма" (their own
 * Audiences) and, unless they are a student, "Програма на учениците". Only
 * while the Schedule is `visible`; otherwise (or with no non-cancelled
 * registration for the event) a 404, the same for both.
 *
 * `asEventAdmin` (the caller holds `events:admin`) adds the teachers' and
 * chaperones' Audiences to the caller's own, so an admin sees the adults'
 * Portal even without a registration for the event.
 */
export async function getPortalScheduleFn(
  payload: { eventId: string; subject: string; asEventAdmin?: boolean },
  dependencies: PortalScheduleDependencies,
): Promise<PortalSchedule> {
  const registrations = (
    await dependencies.registrationRepository.listBySubject(payload.subject)
  ).filter((r) => r.eventId === payload.eventId);
  const audiences = [
    ...new Set([
      ...audiencesOf(registrations),
      ...(payload.asEventAdmin ? EVENT_ADMIN_AUDIENCES : []),
    ]),
  ];
  if (audiences.length === 0) throw new ScheduleNotAvailableError();

  const event = await dependencies.eventRepository.get(payload.eventId);
  const { schedule, locations, entries } = await loadScheduleSnapshot(
    payload.eventId,
    dependencies,
  );
  if (!event || !schedule?.visible) throw new ScheduleNotAvailableError();

  const daysFor = (readerAudiences: ScheduleAudience[]) =>
    projectSchedule({
      event,
      schedule,
      locations,
      entries,
      owners: [],
      reader: { kind: "audience", audiences: readerAudiences },
      now: dependencies.clock.now(),
    }).days;

  const tabs: PortalSchedule["tabs"] = [
    { key: "mine", label: "Моята програма", days: daysFor(audiences) },
  ];
  if (!audiences.includes("students")) {
    tabs.push({
      key: "students",
      label: "Програма на учениците",
      days: daysFor(["students"]),
    });
  }
  return { tabs };
}
