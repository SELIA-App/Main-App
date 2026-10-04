import type { LoggerService, ParticipantDirectory } from "../../core";

interface Payload {
  subject: string;
  /** The participant's global 5-digit code (`participants.code`). */
  code: string;
}

interface Dependencies {
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
}

/**
 * Mirrors the participant's code into Logto as `customData.participantCode`,
 * so it is visible next to the account (e.g. in the Logto console). Our
 * database stays the source of truth; this is a best-effort copy and never
 * throws — a failure is logged and retried on the next registration.
 */
export async function syncParticipantCodeFn(
  { subject, code }: Payload,
  { participantDirectory, loggerService }: Dependencies,
): Promise<void> {
  try {
    const profile = await participantDirectory.findById(subject);
    if (profile?.customData.participantCode === code) return;
    await participantDirectory.mergeCustomData(subject, {
      participantCode: code,
    });
  } catch (error) {
    loggerService.warn({
      message: "Could not store the participant code in Logto",
      subject,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
