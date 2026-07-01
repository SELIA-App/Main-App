export interface ManagementTokenProviderConfig {
  /** Logto tenant endpoint. Token endpoint is `${endpoint}/oidc/token`. */
  endpoint: string;
  clientId: string;
  clientSecret: string;
  /** Management API resource indicator (requested `resource`). */
  resource: string;
  /** Requested scope; Logto's Management API uses `all`. */
  scope?: string;
}

export interface ManagementTokenProvider {
  getToken(): Promise<string>;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

const EXPIRY_SKEW_MS = 60_000;

function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/\/+$/, "");
}

/**
 * Acquires and caches a Logto Management API access token via the OAuth2
 * client-credentials grant. This is the ONLY token this service obtains, and it
 * is for the service (M2M), not for users. The token is refreshed shortly
 * before expiry.
 */
export function createManagementTokenProvider(
  config: ManagementTokenProviderConfig,
): ManagementTokenProvider {
  const tokenEndpoint = `${normalizeEndpoint(config.endpoint)}/oidc/token`;
  const basicAuth = btoa(`${config.clientId}:${config.clientSecret}`);
  let cached: CachedToken | null = null;
  let inFlight: Promise<CachedToken> | null = null;

  async function fetchToken(): Promise<CachedToken> {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      resource: config.resource,
      scope: config.scope ?? "all",
    });

    const response = await fetch(tokenEndpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${basicAuth}`,
      },
      body,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Failed to obtain Logto M2M token (${response.status}): ${detail}`,
      );
    }

    const json = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };

    return {
      accessToken: json.access_token,
      expiresAt: Date.now() + json.expires_in * 1000,
    };
  }

  return {
    async getToken(): Promise<string> {
      if (cached && cached.expiresAt - EXPIRY_SKEW_MS > Date.now()) {
        return cached.accessToken;
      }
      if (!inFlight) {
        inFlight = fetchToken().finally(() => {
          inFlight = null;
        });
      }
      cached = await inFlight;
      return cached.accessToken;
    },
  };
}
