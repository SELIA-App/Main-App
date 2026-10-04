import type { LoggerService, ParticipantDirectory } from "../../core";

interface Payload {
  subject: string;
  teacherSubject: string;
}

interface Dependencies {
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

/**
 * Stores the teacher's subject in their Logto `customData`. Written by this
 * service (Management API) so `customData` can stay read-only for participants
 * in Logto's Account Center. Returns false if the participant is unknown.
 */
export async function setTeacherSubjectFn(
  { subject, teacherSubject }: Payload,
  { participantDirectory, loggerService }: Dependencies,
): Promise<boolean> {
  loggerService.debug(`Setting teacher subject in Logto: ${subject}`);
  return participantDirectory.mergeCustomData(subject, { teacherSubject });
}
