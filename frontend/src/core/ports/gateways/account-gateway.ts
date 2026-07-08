import type { AccountSummary } from "../../entities";

/** Result of kicking off a social link: where to send the user + the record to resume with. */
export interface SocialVerification {
  verificationRecordId: string;
  authorizationUri: string;
}

/**
 * Self-service account management against Logto's Account API (called directly,
 * cross-origin — that surface is CORS-enabled). All operations that add/remove
 * an identity are "sensitive" and require a prior identity verification: obtain
 * a `verificationRecordId` (password or email code), then pass it as the
 * `logto-verification-id` on the mutating call.
 *
 * Discovery of *whether* linking is enabled and *which* connectors exist is NOT
 * here — that comes from the backend (see `MeGateway.getAccountLinking`),
 * because Logto's `.well-known` config isn't CORS-readable from the browser.
 */
export interface AccountGateway {
  /** The current user's account summary (password/email presence + linked identities). */
  getAccount(): Promise<AccountSummary>;

  // --- Identity verification (produces the `logto-verification-id`) ---
  /** Verify by password; resolves to a verification record id. */
  verifyPassword(password: string): Promise<string>;
  /** Send an email verification code; resolves to the pending record id. */
  sendEmailVerificationCode(email: string): Promise<string>;
  /** Confirm the emailed code; resolves to a verified record id. */
  verifyEmailCode(input: {
    email: string;
    verificationId: string;
    code: string;
  }): Promise<string>;

  // --- Social linking ---
  /** Begin linking a social identity; returns the authorization URI to redirect to. */
  startSocialLink(input: {
    connectorId: string;
    redirectUri: string;
    state: string;
  }): Promise<SocialVerification>;
  /** Complete the social handshake with the provider's callback data. */
  verifySocialLink(input: {
    verificationRecordId: string;
    connectorData: Record<string, unknown>;
  }): Promise<string>;
  /** Attach the verified social identity to the current user. */
  linkIdentity(input: {
    verificationRecordId: string;
    newIdentifierVerificationRecordId: string;
  }): Promise<void>;
  /** Remove a linked social identity by its connector target. */
  unlinkIdentity(input: {
    target: string;
    verificationRecordId: string;
  }): Promise<void>;
}
