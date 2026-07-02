import type {
  RegistrationRepository,
  Score,
  ScoreForm,
  ScoreRepository,
} from "../../core";

export class RegistrationNotFoundError extends Error {
  constructor(message = "Registration not found") {
    super(message);
    this.name = "RegistrationNotFoundError";
  }
}

export class ScoreConflictError extends Error {
  constructor(message = "Registration is already scored") {
    super(message);
    this.name = "ScoreConflictError";
  }
}

interface Payload {
  registrationId: string;
  form: ScoreForm;
}

interface Dependencies {
  scoreRepository: ScoreRepository;
  registrationRepository: RegistrationRepository;
}

/**
 * Scores a registration. Rejects unknown registrations and duplicate scores.
 *
 * Note the cross-domain access: the registration is verified through the
 * injected {@link RegistrationRepository} PORT — scoring never reaches into
 * registration's tables directly. When scoring is one day extracted into its own
 * service, this port is swapped for an M2M REST client with no change here.
 */
export async function createScoreFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Score> {
  const { registrationId, form } = payload;
  const { scoreRepository, registrationRepository } = dependencies;

  const registration = await registrationRepository.get(registrationId);
  if (!registration) {
    throw new RegistrationNotFoundError();
  }

  const existing = await scoreRepository.findByRegistration(registrationId);
  if (existing) {
    throw new ScoreConflictError();
  }

  return scoreRepository.create({ ...form, registrationId });
}
