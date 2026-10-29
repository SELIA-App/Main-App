import type {
  ParticipationRole,
  PortalSchedule,
  Registration,
  RegistrationRepository,
  ScheduleAudience,
} from "../../core";
import { sofiaDateOf } from "./dates";
import { ScheduleNotAvailableError } from "./errors";
import { projectSchedule } from "./projection";
import type { ScheduleDependencies } from "./scheduleFns";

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
 * The Portal's Schedule for a participant: "Моята програма" (their own
 * Audiences) and, unless they are a student, "Програма на учениците". Only
 * while the Schedule is `visible`; otherwise (or with no non-cancelled
 * registration for the event) a 404, the same for both.
 */
export async function getPortalScheduleFn(
  payload: { eventId: string; subject: string },
  dependencies: PortalScheduleDependencies,
): Promise<PortalSchedule> {
  const registrations = (
    await dependencies.registrationRepository.listBySubject(payload.subject)
  ).filter((r) => r.eventId === payload.eventId);
  const audiences = audiencesOf(registrations);
  if (audiences.length === 0) throw new ScheduleNotAvailableError();

  const [event, schedule] = await Promise.all([
    dependencies.eventRepository.get(payload.eventId),
    dependencies.scheduleRepository.findByEvent(payload.eventId),
  ]);
  if (!event || !schedule?.visible) throw new ScheduleNotAvailableError();

  const [locations, entries] = await Promise.all([
    dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
    dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
  ]);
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

/**
 * The event to send the caller to when they open the Portal: set when exactly
 * one event has a non-cancelled registration of theirs, is running today
 * (Europe/Sofia, `startsAt`…`endsAt`) and has a visible Schedule.
 */
export async function findActiveScheduleEventFn(
  payload: { subject: string },
  dependencies: PortalScheduleDependencies,
): Promise<string | null> {
  const registrations = (
    await dependencies.registrationRepository.listBySubject(payload.subject)
  ).filter(isActive);
  const eventIds = [...new Set(registrations.map((r) => r.eventId))];
  const today = sofiaDateOf(dependencies.clock.now());

  const active: string[] = [];
  for (const eventId of eventIds) {
    const event = await dependencies.eventRepository.get(eventId);
    if (!event?.startsAt) continue;
    const first = sofiaDateOf(event.startsAt);
    const last = event.endsAt ? sofiaDateOf(event.endsAt) : first;
    if (today < first || today > last) continue;
    const schedule = await dependencies.scheduleRepository.findByEvent(eventId);
    if (schedule?.visible) active.push(eventId);
  }
  return active.length === 1 ? active[0]! : null;
}
