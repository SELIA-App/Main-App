import type { Score, ScoreRepository } from "../../core";

interface Payload {
  registrationId: string;
}

interface Dependencies {
  scoreRepository: ScoreRepository;
}

export async function getScoreByRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Score | null> {
  return dependencies.scoreRepository.findByRegistration(payload.registrationId);
}
