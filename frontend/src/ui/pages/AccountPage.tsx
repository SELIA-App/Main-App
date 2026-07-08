import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, LogIn, Unlink } from "lucide-react";
import { toast } from "sonner";
import {
  useAccount,
  useAccountCenterConfig,
  useSocialConnectors,
} from "@/application/account";
import { qk } from "@/application/queryKeys";
import type { SocialConnectorInfo } from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { useAuth } from "../hooks/useAuth";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { IdentityVerifyDialog } from "../components/registration/IdentityVerifyDialog";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import {
  LINK_CALLBACK_PATH,
  stashPendingLink,
} from "../lib/socialLink";

type PendingAction = { kind: "link" | "unlink"; connector: SocialConnectorInfo };

export function AccountPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const queryClient = useQueryClient();

  const config = useAccountCenterConfig(isAuthenticated);
  const connectors = useSocialConnectors(isAuthenticated);
  const account = useAccount(isAuthenticated);

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);

  if (!isLoading && !isAuthenticated) {
    return (
      <RegistrationLayout>
        <Card>
          <CardHeader>
            <CardTitle>Профил</CardTitle>
            <CardDescription>
              Влезте, за да управлявате свързаните си профили.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => login("/account")}>
              <LogIn className="h-4 w-4" />
              Вход
            </Button>
          </CardContent>
        </Card>
      </RegistrationLayout>
    );
  }

  const linkingAvailable = config.data?.enabled && config.data.social === "Edit";
  const linkedByTarget = new Map(
    (account.data?.identities ?? []).map((i) => [i.target, i]),
  );

  function beginAction(action: PendingAction) {
    setPending(action);
    setVerifyOpen(true);
  }

  async function onVerified(verificationRecordId: string) {
    if (!pending) return;
    const { kind, connector } = pending;

    if (kind === "unlink") {
      try {
        await gateways.account.unlinkIdentity({
          target: connector.target,
          verificationRecordId,
        });
        await queryClient.invalidateQueries({ queryKey: qk.account });
        toast.success(`${connector.name} е отвързан.`);
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : `Неуспешно отвързване на ${connector.name}.`,
        );
      }
      return;
    }

    // Link: kick off the social handshake, remember how to resume, then leave.
    try {
      const state = crypto.randomUUID();
      const redirectUri = `${window.location.origin}${LINK_CALLBACK_PATH}`;
      const { verificationRecordId: socialRecordId, authorizationUri } =
        await gateways.account.startSocialLink({
          connectorId: connector.id,
          redirectUri,
          state,
        });
      stashPendingLink({
        socialRecordId,
        identityVerificationId: verificationRecordId,
        state,
        redirectUri,
        connectorName: connector.name,
      });
      window.location.assign(authorizationUri);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : `Неуспешно свързване с ${connector.name}.`,
      );
    }
  }

  return (
    <RegistrationLayout>
      <Card>
        <CardHeader>
          <CardTitle>Свързани профили</CardTitle>
          <CardDescription>
            Свържете GitHub и Discord профилите си, за да влизате с тях.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {!linkingAvailable && !config.isLoading ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              Свързването на профили не е активирано за момента.
            </p>
          ) : null}

          {connectors.isLoading ? (
            <p className="text-sm text-muted-foreground">Зареждане…</p>
          ) : connectors.data && connectors.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Няма налични социални конектори.
            </p>
          ) : (
            connectors.data?.map((connector) => {
              const linked = linkedByTarget.get(connector.target);
              return (
                <div
                  key={connector.id}
                  className="flex items-center justify-between gap-4 rounded-lg border p-4"
                >
                  <div className="flex items-center gap-3">
                    {connector.logo ? (
                      <img
                        src={connector.logo}
                        alt=""
                        className="h-8 w-8 rounded"
                      />
                    ) : null}
                    <div>
                      <div className="font-medium">{connector.name}</div>
                      {linked ? (
                        <Badge variant="secondary" className="mt-1">
                          Свързан
                        </Badge>
                      ) : (
                        <div className="text-sm text-muted-foreground">
                          Не е свързан
                        </div>
                      )}
                    </div>
                  </div>

                  {linked ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!linkingAvailable}
                      onClick={() => beginAction({ kind: "unlink", connector })}
                    >
                      <Unlink className="h-4 w-4" />
                      Отвържи
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={!linkingAvailable}
                      onClick={() => beginAction({ kind: "link", connector })}
                    >
                      <Link2 className="h-4 w-4" />
                      Свържи
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {account.data ? (
        <IdentityVerifyDialog
          open={verifyOpen}
          onOpenChange={setVerifyOpen}
          account={account.data}
          title={
            pending?.kind === "unlink"
              ? `Отвързване на ${pending.connector.name}`
              : `Свързване с ${pending?.connector.name ?? ""}`
          }
          onVerified={onVerified}
        />
      ) : null}
    </RegistrationLayout>
  );
}
