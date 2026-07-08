/**
 * The social-link flow leaves the app (redirect to GitHub/Discord) and comes
 * back to {@link LINK_CALLBACK_PATH}. This is the state we stash in
 * sessionStorage so the callback can resume: the two verification records to
 * combine, plus display/return context.
 */
export interface PendingSocialLink {
  /** Record from `POST /verifications/social` — becomes the new identifier. */
  socialRecordId: string;
  /** Record proving current identity — sent as `logto-verification-id`. */
  identityVerificationId: string;
  /** CSRF-ish value echoed by the provider; must match on return. */
  state: string;
  /** The exact redirect URI used to start the flow (echoed to verify). */
  redirectUri: string;
  connectorName: string;
}

const KEY = "selia:social-link";

export const LINK_CALLBACK_PATH = "/account/link-callback";

export function stashPendingLink(pending: PendingSocialLink): void {
  sessionStorage.setItem(KEY, JSON.stringify(pending));
}

export function takePendingLink(): PendingSocialLink | null {
  const raw = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingSocialLink;
  } catch {
    return null;
  }
}
