import type { GenericRepository } from "./generic-repository";

/**
 * Local, non-authoritative reference to a participant known to this domain.
 * Holds ONLY the Logto subject (a foreign reference) plus onboarding
 * timestamps — deliberately no profile data. Profile data is owned by Logto and
 * read through the ParticipantDirectory port.
 */
export interface ParticipantReference {
  logtoSubject: string;
  /**
   * Global 5-digit participant id — unique across participants and stable for a
   * person across every event. `null` until their first registration allocates
   * one (see {@link ParticipantRepository.ensureCode}).
   */
  code: string | null;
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
  /** The participant holding this 5-digit code, if any. */
  findByCode(code: string): Promise<ParticipantReference | null>;
  /**
   * Return the participant's global 5-digit code, allocating a unique one on
   * first call (idempotent thereafter). The participant row must already exist
   * (provisioning ensures it). Run inside a transaction when the caller also
   * writes dependent rows (e.g. registration).
   */
  ensureCode(logtoSubject: string): Promise<string>;
}
