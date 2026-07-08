import type { AccountSummary, LinkedIdentity } from "@/core/entities";
import type { AccountGateway, SocialVerification } from "@/core/ports";
import type { LogtoAccountClient } from "../logtoAccountClient";

// --- Raw Logto response shapes (only the fields we consume) ---

interface RawAccount {
  primaryEmail?: string | null;
  hasPassword?: boolean;
  identities?: Record<string, { userId: string; details?: Record<string, unknown> }>;
}

export function createAccountGateway(client: LogtoAccountClient): AccountGateway {
  return {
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
