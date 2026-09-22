import type { AccountSummary, LinkedIdentity } from "@/core/entities";
import type { AccountGateway, SocialVerification } from "@/core/ports";
import type { LogtoAccountClient } from "../logtoAccountClient";

// --- Raw Logto response shapes (only the fields we consume) ---

interface RawAccount {
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  hasPassword?: boolean;
  customData?: Record<string, unknown>;
  identities?: Record<
    string,
    { userId: string; details?: Record<string, unknown> }
  >;
}

export function createAccountGateway(
  client: LogtoAccountClient,
): AccountGateway {
  return {
    async getAccount() {
      const raw = await client.get<RawAccount>("/api/my-account");
      const identities = Object.entries(
        raw.identities ?? {},
      ).map<LinkedIdentity>(([target, value]) => ({
        target,
        userId: value.userId,
        details: value.details,
      }));
      const summary: AccountSummary = {
        hasPassword: raw.hasPassword ?? false,
        primaryEmail: raw.primaryEmail ?? null,
        primaryPhone: raw.primaryPhone ?? null,
        identities,
      };
      return summary;
    },

    async updateCustomData(fields) {
      const current = await client.get<RawAccount>("/api/my-account");
      await client.patch("/api/my-account", {
        customData: {
          ...(current.customData ?? {}),
          ...fields,
        },
      });
    },

    async verifyPassword({ password }) {
      const { verificationRecordId } = await client.post<{
        verificationRecordId: string;
      }>("/api/verifications/password", { password });
      return verificationRecordId;
    },

    async sendIdentifierVerificationCode({ type, value }) {
      const { verificationRecordId } = await client.post<{
        verificationRecordId: string;
      }>("/api/verifications/verification-code", {
        identifier: { type, value },
      });
      return verificationRecordId;
    },

    async verifyIdentifierCode({ type, value, verificationId, code }) {
      const { verificationRecordId } = await client.post<{
        verificationRecordId: string;
      }>("/api/verifications/verification-code/verify", {
        identifier: { type, value },
        verificationId,
        code,
      });
      return verificationRecordId;
    },

    async updatePrimaryIdentifier({
      type,
      value,
      identityVerificationRecordId,
      newIdentifierVerificationRecordId,
    }) {
      const field = type === "email" ? "email" : "phone";
      await client.post(
        `/api/my-account/primary-${type}`,
        { [field]: value, newIdentifierVerificationRecordId },
        { "logto-verification-id": identityVerificationRecordId },
      );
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

    async linkIdentity({
      verificationRecordId,
      newIdentifierVerificationRecordId,
    }) {
      await client.post(
        "/api/my-account/identities",
        { newIdentifierVerificationRecordId },
        { "logto-verification-id": verificationRecordId },
      );
    },

    async unlinkIdentity({ target, verificationRecordId }) {
      await client.del(
        `/api/my-account/identities/${encodeURIComponent(target)}`,
        {
          "logto-verification-id": verificationRecordId,
        },
      );
    },
  };
}
