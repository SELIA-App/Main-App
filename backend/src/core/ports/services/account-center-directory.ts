/**
 * A social connector offered by the Logto tenant, reduced to what a first-party
 * app needs to render a "link account" affordance and start the flow.
 */
export interface SocialConnectorSummary {
  /** Connector instance id — passed as `connectorId` when starting a link. */
  id: string;
  /** Stable identity key (e.g. `github`, `discord`); how identities are keyed. */
  target: string;
  name: string;
  logo: string;
  logoDark?: string;
}

/**
 * Whether self-service social linking is usable right now, plus the connectors
 * to offer. `available` folds together "Account API enabled" and "social
 * identities editable" so the client gets a single boolean.
 */
export interface AccountLinkingOptions {
  available: boolean;
  connectors: SocialConnectorSummary[];
}

/**
 * Reads the Logto tenant's account-center configuration and social connectors.
 * These live on Logto's `.well-known/*` endpoints, which are **same-origin only**
 * (no CORS) — so a browser SPA on another origin can't read them directly. This
 * port lets the backend read them server-to-server and expose the result on its
 * own origin.
 */
export interface AccountCenterDirectory {
  getLinkingOptions(): Promise<AccountLinkingOptions>;
}
