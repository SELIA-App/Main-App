import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, LogIn, Mail, Pencil, Phone, Unlink, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAccount, useAccountLinking } from "@/application/account";
import { useMyProfile, useUpdateMyProfile } from "@/application/me";
import { qk } from "@/application/queryKeys";
import type {
  AccountIdentifierType,
  SocialConnectorInfo,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { useAuth } from "../hooks/useAuth";
import { RegistrationLayout } from "../components/RegistrationLayout";
import { IdentityVerifyDialog } from "../components/registration/IdentityVerifyDialog";
import { IdentifierChangeDialog } from "../components/account/IdentifierChangeDialog";
import {
  ProfileDetailsForm,
  type ProfileDetailsFormValue,
} from "../components/account/ProfileDetailsForm";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { LINK_CALLBACK_PATH, stashPendingLink } from "../lib/socialLink";
import "./account-profile.css";

type PendingAction =
  | { kind: "link" | "unlink"; connector: SocialConnectorInfo }
  | { kind: "identifier"; type: AccountIdentifierType };

type IdentifierChange = {
  type: AccountIdentifierType;
  identityVerificationRecordId: string;
};

export function AccountPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const queryClient = useQueryClient();

  const linking = useAccountLinking(isAuthenticated);
  const account = useAccount(isAuthenticated);
  const profile = useMyProfile(isAuthenticated);
  const updateProfile = useUpdateMyProfile();

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [identifierChange, setIdentifierChange] =
    useState<IdentifierChange | null>(null);
  const [identifierOpen, setIdentifierOpen] = useState(false);

  useEffect(() => {
    if (!verifyOpen && identifierChange) setIdentifierOpen(true);
  }, [identifierChange, verifyOpen]);

  if (!isLoading && !isAuthenticated) {
    return (
      <RegistrationLayout dashboardTheme>
        <section className="account-sign-in" aria-labelledby="account-sign-in-title">
          <span className="account-card-icon account-card-icon--blue" aria-hidden="true"><UserRound /></span>
          <p className="account-eyebrow">ЛИЧЕН ПРОФИЛ</p>
          <h1 id="account-sign-in-title">Влезте в профила си</h1>
          <p>Влезте, за да прегледате личните си данни и начините за вход.</p>
          <Button className="account-primary-action" onClick={() => login("/account")}>
              <LogIn className="h-4 w-4" />
              Вход
          </Button>
        </section>
      </RegistrationLayout>
    );
  }

  const linkingAvailable = linking.data?.available ?? false;
  const connectors = linking.data?.connectors ?? [];
  const linkedByTarget = new Map(
    (account.data?.identities ?? []).map((i) => [i.target, i]),
  );

  function beginAction(action: PendingAction) {
    setPending(action);
    setVerifyOpen(true);
  }

  async function onVerified(verificationRecordId: string) {
    if (!pending) return;
    if (pending.kind === "identifier") {
      setIdentifierChange({
        type: pending.type,
        identityVerificationRecordId: verificationRecordId,
      });
      return;
    }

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
          err instanceof ApiError
            ? err.message
            : `Неуспешно отвързване на ${connector.name}.`,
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
        err instanceof ApiError
          ? err.message
          : `Неуспешно свързване с ${connector.name}.`,
      );
    }
  }

  async function saveProfile(values: ProfileDetailsFormValue) {
    try {
      await updateProfile.mutateAsync(values);
      toast.success("Личните данни са запазени.");
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Личните данни не можаха да бъдат запазени.",
      );
    }
  }

  async function identifierChanged() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.account }),
      queryClient.invalidateQueries({ queryKey: qk.myProfile }),
    ]);
    toast.success(
      `${identifierChange?.type === "email" ? "Имейлът" : "Телефонът"} е променен.`,
    );
    setIdentifierChange(null);
  }

  function beginIdentifierChange({ type }: { type: AccountIdentifierType }) {
    setPending({ kind: "identifier", type });
    setVerifyOpen(true);
  }

  return (
    <RegistrationLayout dashboardTheme>
      <div className="account-profile">
        <header className="account-profile-heading">
          <p className="account-eyebrow">ЛИЧЕН ПРОФИЛ</p>
          <h1>Моят профил</h1>
          <p>Прегледайте и редактирайте личните си данни и начините за вход.</p>
        </header>

        <div className="account-profile-grid">
          <section className="account-profile-card account-profile-card--details" aria-labelledby="account-details-title">
            <div className="account-card-heading">
              <span className="account-card-icon account-card-icon--purple" aria-hidden="true"><UserRound /></span>
              <div>
                <h2 id="account-details-title">Лични данни</h2>
              </div>
            </div>
        {profile.isLoading ? (
          <p className="text-sm text-muted-foreground">Зареждане…</p>
        ) : profile.data ? (
          <ProfileDetailsForm
            profile={profile.data}
            isSaving={updateProfile.isPending}
            onSubmit={saveProfile}
          />
        ) : (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Профилните данни не могат да бъдат заредени в момента.
          </p>
        )}
          </section>

          <div className="account-profile-side">
            <section className="account-profile-card account-profile-card--contacts" aria-labelledby="account-contacts-title">
              <div className="account-card-heading">
                <span className="account-card-icon account-card-icon--blue" aria-hidden="true"><Mail /></span>
                <div>
                  <h2 id="account-contacts-title">Контакти</h2>
                </div>
              </div>
        {account.isLoading ? (
          <p className="text-sm text-muted-foreground">Зареждане…</p>
        ) : account.data ? (
          <div className="account-contact-list">
            {[
              {
                type: "email" as const,
                label: "Имейл",
                value: account.data.primaryEmail,
                icon: Mail,
              },
              {
                type: "phone" as const,
                label: "Телефон",
                value: account.data.primaryPhone,
                icon: Phone,
              },
            ].map(({ type, label, value, icon: Icon }) => (
              <div
                key={type}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{label}</div>
                    <div className="truncate text-sm text-muted-foreground">
                      {value ?? "Не е добавен"}
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => beginIdentifierChange({ type })}
                >
                  <Pencil className="h-4 w-4" />
                  Промени
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Данните за контакт не могат да бъдат заредени в момента.
          </p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Новият имейл или телефон се активира едва след потвърждение с код от
          Logto.
        </p>
            </section>

            <section className="account-profile-card account-profile-card--links" aria-labelledby="account-links-title">
              <div className="account-card-heading">
                <span className="account-card-icon account-card-icon--green" aria-hidden="true"><Link2 /></span>
                <div>
                  <h2 id="account-links-title">Свързани профили</h2>
                </div>
              </div>
        <div className="grid gap-4">
          {linking.isLoading ? (
            <p className="text-sm text-muted-foreground">Зареждане…</p>
          ) : !linkingAvailable ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              Свързването на профили не е активирано за момента.
            </p>
          ) : connectors.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Няма налични социални конектори.
            </p>
          ) : (
            connectors.map((connector) => {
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
        </div>
            </section>
          </div>
        </div>
      </div>

      {account.data ? (
        <IdentityVerifyDialog
          open={verifyOpen}
          onOpenChange={setVerifyOpen}
          account={account.data}
          title={
            pending?.kind === "identifier"
              ? `Потвърдете самоличността си`
              : pending?.kind === "unlink"
                ? `Отвързване на ${pending.connector.name}`
                : `Свързване с ${pending?.connector.name ?? ""}`
          }
          description="Преди тази промяна трябва да потвърдим, че това сте вие."
          onVerified={onVerified}
        />
      ) : null}

      {identifierChange ? (
        <IdentifierChangeDialog
          open={identifierOpen}
          onOpenChange={(open) => {
            setIdentifierOpen(open);
            if (!open) setIdentifierChange(null);
          }}
          type={identifierChange.type}
          currentValue={
            identifierChange.type === "email"
              ? account.data?.primaryEmail ?? null
              : account.data?.primaryPhone ?? null
          }
          identityVerificationRecordId={
            identifierChange.identityVerificationRecordId
          }
          onChanged={identifierChanged}
        />
      ) : null}
    </RegistrationLayout>
  );
}
