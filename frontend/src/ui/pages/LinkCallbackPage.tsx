import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { qk } from "@/application/queryKeys";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { takePendingLink } from "../lib/socialLink";

/**
 * Return leg of the social-link redirect. The provider sends the user back here
 * with callback params; we finish the two-step Account API dance — verify the
 * social connection, then attach it to the account — and return to /account.
 */
export function LinkCallbackPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("Завършване на свързването…");
  // Guard against React 18 StrictMode double-invocation consuming the record twice.
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    (async () => {
      const params = Object.fromEntries(new URLSearchParams(window.location.search));
      const pending = takePendingLink();

      const done = (text: string) => {
        setMessage(text);
        router.history.push("/account");
      };

      if (!pending) {
        done("Сесията за свързване изтече. Опитайте отново.");
        return;
      }
      if (params.error) {
        toast.error(String(params.error_description ?? params.error));
        done("Свързването беше отказано.");
        return;
      }
      if (params.state && params.state !== pending.state) {
        toast.error("Невалиден отговор при свързването.");
        done("Свързването беше прекратено.");
        return;
      }

      try {
        // `connectorData` is the provider's callback payload; Logto also expects
        // the original redirectUri echoed back so it can complete the exchange.
        const verifiedRecordId = await gateways.account.verifySocialLink({
          verificationRecordId: pending.socialRecordId,
          connectorData: { ...params, redirectUri: pending.redirectUri },
        });
        await gateways.account.linkIdentity({
          verificationRecordId: pending.identityVerificationId,
          newIdentifierVerificationRecordId: verifiedRecordId,
        });
        await queryClient.invalidateQueries({ queryKey: qk.account });
        toast.success(`${pending.connectorName} е свързан.`);
        done("Готово.");
      } catch (err) {
        toast.error(
          err instanceof ApiError
            ? err.message
            : `Неуспешно свързване с ${pending.connectorName}.`,
        );
        done("Свързването беше неуспешно.");
      }
    })();
  }, [router, queryClient]);

  return <div className="py-16 text-center text-muted-foreground">{message}</div>;
}
