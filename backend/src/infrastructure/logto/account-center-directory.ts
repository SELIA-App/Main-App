import type {
  AccountCenterDirectory,
  AccountLinkingOptions,
  SocialConnectorSummary,
} from "../../core";

export interface LogtoAccountCenterDirectoryConfig {
  /** Logto tenant endpoint; config is read from `${endpoint}/api/.well-known/*`. */
  endpoint: string;
}

interface RawAccountCenter {
  enabled?: boolean;
  fields?: { social?: "Off" | "ReadOnly" | "Edit" };
}

interface RawSignInExp {
  socialConnectors?: Array<{
    id: string;
    target: string;
    name?: Record<string, string> | string;
    logo?: string;
    logoDark?: string;
  }>;
}

function normalizeEndpoint(endpoint: string): string {
  return endpoint.replace(/\/+$/, "");
}

/** Connector names are i18n maps ({ en: "GitHub", … }); pick a sensible label. */
function connectorLabel(
  name: Record<string, string> | string | undefined,
  target: string,
): string {
  if (typeof name === "string") return name;
  if (name) return name.en ?? Object.values(name)[0] ?? target;
  return target;
}

/**
 * AccountCenterDirectory backed by Logto's public `.well-known` endpoints. No
 * token needed — they're unauthenticated. Read here server-to-server precisely
 * because they carry no CORS headers and can't be read from a browser on
 * another origin.
 */
export function createLogtoAccountCenterDirectory(
  config: LogtoAccountCenterDirectoryConfig,
): AccountCenterDirectory {
  const base = normalizeEndpoint(config.endpoint);

  async function getJson<T>(path: string): Promise<T> {
    const response = await fetch(`${base}${path}`);
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Logto config error (${response.status}): ${detail}`);
    }
    return (await response.json()) as T;
  }

  return {
    async getLinkingOptions(): Promise<AccountLinkingOptions> {
      const [center, signInExp] = await Promise.all([
        getJson<RawAccountCenter>("/api/.well-known/account-center"),
        getJson<RawSignInExp>("/api/.well-known/sign-in-exp"),
      ]);

      const available =
        (center.enabled ?? false) && center.fields?.social === "Edit";

      const connectors = (signInExp.socialConnectors ?? []).map<SocialConnectorSummary>(
        (c) => ({
          id: c.id,
          target: c.target,
          name: connectorLabel(c.name, c.target),
          logo: c.logo ?? "",
          logoDark: c.logoDark,
        }),
      );

      return { available, connectors };
    },
  };
}
