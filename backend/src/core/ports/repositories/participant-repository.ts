import type { GenericRepository } from "./generic-repository";

/**
 * Local, non-authoritative reference to a participant known to this domain.
 * Holds ONLY the Logto subject (a foreign reference) plus onboarding
 * timestamps — deliberately no profile data. Profile data is owned by Logto and
 * read through the ParticipantDirectory port.
 */
export interface ParticipantReference {
  logtoSubject: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateParticipantInput {
  logtoSubject: string;
}

export interface ParticipantRepository
  extends GenericRepository<ParticipantReference, CreateParticipantInput> {
  /** Idempotently record that a Logto subject has onboarded into this domain. */
  ensure(logtoSubject: string): Promise<void>;
  exists(logtoSubject: string): Promise<boolean>;
  findBySubject(logtoSubject: string): Promise<ParticipantReference | null>;
}
