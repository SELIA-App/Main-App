import type {
  AccountCenterConfig,
  AccountSummary,
  FieldPermission,
  LinkedIdentity,
  SocialConnectorInfo,
} from "@/core/entities";
import type { AccountGateway, SocialVerification } from "@/core/ports";
import type { LogtoAccountClient } from "../logtoAccountClient";

// --- Raw Logto response shapes (only the fields we consume) ---

interface RawAccountCenter {
  enabled?: boolean;
  fields?: { social?: FieldPermission };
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

interface RawAccount {
  primaryEmail?: string | null;
  hasPassword?: boolean;
  identities?: Record<string, { userId: string; details?: Record<string, unknown> }>;
}

/** Connector names are i18n maps ({ en: "GitHub", … }); pick a sensible label. */
function connectorLabel(name: Record<string, string> | string | undefined, target: string): string {
  if (typeof name === "string") return name;
  if (name) return name.en ?? Object.values(name)[0] ?? target;
  return target;
}

export function createAccountGateway(client: LogtoAccountClient): AccountGateway {
  return {
    async getAccountCenterConfig() {
      const raw = await client.get<RawAccountCenter>("/api/.well-known/account-center");
      const config: AccountCenterConfig = {
        enabled: raw.enabled ?? false,
        social: raw.fields?.social ?? "Off",
      };
      return config;
    },

    async listSocialConnectors() {
      const raw = await client.get<RawSignInExp>("/api/.well-known/sign-in-exp");
      return (raw.socialConnectors ?? []).map<SocialConnectorInfo>((c) => ({
        id: c.id,
        target: c.target,
        name: connectorLabel(c.name, c.target),
        logo: c.logo ?? "",
        logoDark: c.logoDark,
      }));
    },

    async getAccount() {
      const raw = await client.get<RawAccount>("/api/my-account");
      const identities = Object.entries(raw.identities ?? {}).map<LinkedIdentity>(
        ([target, value]) => ({ target, userId: value.userId, details: value.details }),
      );
      const summary: AccountSummary = {
        hasPassword: raw.hasPassword ?? false,
        primaryEmail: raw.primaryEmail ?? null,
        identities,
      };
      return summary;
    },

    async verifyPassword(password) {
      const { verificationRecordId } = await client.post<{ verificationRecordId: string }>(
        "/api/verifications/password",
        { password },
      );
      return verificationRecordId;
    },

    async sendEmailVerificationCode(email) {
      const { verificationRecordId } = await client.post<{ verificationRecordId: string }>(
        "/api/verifications/verification-code",
        { identifier: { type: "email", value: email } },
      );
      return verificationRecordId;
    },

    async verifyEmailCode({ email, verificationId, code }) {
      const { verificationRecordId } = await client.post<{ verificationRecordId: string }>(
        "/api/verifications/verification-code/verify",
        { identifier: { type: "email", value: email }, verificationId, code },
      );
      return verificationRecordId;
    },

    async startSocialLink({ connectorId, redirectUri, state }) {
      return client.post<SocialVerification>("/api/verifications/social", {
        connectorId,
        redirectUri,
        state,
      });
    },

    async verifySocialLink({ verificationRecordId, connectorData }) {
      const result = await client.post<{ verificationRecordId: string }>(
        "/api/verifications/social/verify",
        { verificationRecordId, connectorData },
      );
      return result.verificationRecordId;
    },

    async linkIdentity({ verificationRecordId, newIdentifierVerificationRecordId }) {
      await client.post(
        "/api/my-account/identities",
        { newIdentifierVerificationRecordId },
        { "logto-verification-id": verificationRecordId },
      );
    },

    async unlinkIdentity({ target, verificationRecordId }) {
      await client.del(`/api/my-account/identities/${encodeURIComponent(target)}`, {
        "logto-verification-id": verificationRecordId,
      });
    },
  };
}
