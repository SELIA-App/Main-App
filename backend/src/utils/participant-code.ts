/**
 * Participant codes are short, human-facing identifiers printed on badges and
 * used for on-site check-in search. Five digits (10000–99999) — always exactly
 * five visible digits, no leading-zero ambiguity — unique across participants
 * (one per person, stable across every event they enter).
 */
export function generateParticipantCode(): string {
  return String(10000 + Math.floor(Math.random() * 90000));
}

/**
 * Draws codes until `isTaken` reports one free, giving up after `maxAttempts`.
 * The retry guards against the (rare) collision within an event's code space.
 */
export async function allocateParticipantCode(
  isTaken: (code: string) => Promise<boolean>,
  maxAttempts = 20,
): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const code = generateParticipantCode();
    if (!(await isTaken(code))) return code;
  }
  throw new Error("Could not allocate a unique participant code");
}
