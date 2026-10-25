import { LogtoError, useHandleSignInCallback } from "@logto/react";
import { useRouter } from "@tanstack/react-router";
import { Clock, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import {
  peekPostLoginRedirect,
  takePostLoginRedirect,
} from "@/infrastructure/auth/postLoginRedirect";
import { clearSessionExpired } from "@/infrastructure/auth/sessionExpiry";
import { Button } from "@/ui/components/ui/button";
import { useAuth } from "@/ui/hooks/useAuth";

/**
 * The SDK checks the ID token's `iat`/`exp` against the device clock (5 min
 * tolerance), so a phone or PC with a wrong clock or time zone fails every
 * sign-in — and retrying just loops, since each new token carries the same
 * server time. Only fixing the clock helps, so say so.
 */
function isClockSkewError(error: unknown): boolean {
  if (error instanceof LogtoError) return error.code === "id_token.invalid_iat";
  // jose's JWTExpired: the device clock is more than an hour ahead.
  return (error as { code?: unknown } | null)?.code === "ERR_JWT_EXPIRED";
}

const deviceTime = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function CallbackPage() {
  const router = useRouter();
  const { login, logout } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const [stalled, setStalled] = useState(false);
  const hasCallbackParameters = new URLSearchParams(window.location.search).has("state");
  const { isLoading, error } = useHandleSignInCallback(() => {
    // A 401 is latched until a complete authentication round-trip succeeds.
    // Clear it here, while the new Logto credentials are already installed.
    clearSessionExpired();
    // Return the user exactly where they triggered sign-in (path + query),
    // e.g. /register?event=…&step=1 or /events/$slug/participants.
    router.history.push(takePostLoginRedirect());
  });

  // A callback whose browser-side PKCE state was lost is not handled by the
  // SDK and would otherwise sit on "Пренасочване…" forever.
  useEffect(() => {
    if (isLoading || error || !hasCallbackParameters) {
      setStalled(false);
      return;
    }
    const timeout = window.setTimeout(() => setStalled(true), 4_000);
    return () => window.clearTimeout(timeout);
  }, [error, hasCallbackParameters, isLoading]);

  useEffect(() => {
    if (!retrying) return;
    const timeout = window.setTimeout(() => setRetrying(false), 15_000);
    return () => window.clearTimeout(timeout);
  }, [retrying]);

  const retrySignIn = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await login(peekPostLoginRedirect());
    } catch {
      // Keep the recovery screen visible; it already explains the next step.
      setRetrying(false);
    }
  };

  if (error || stalled || (!isLoading && !hasCallbackParameters)) {
    const clockSkew = isClockSkewError(error);
    const Icon = clockSkew ? Clock : KeyRound;
    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
        <section
          aria-labelledby="sign-in-error-title"
          role="alert"
          className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg"
        >
          <Icon className="mx-auto mb-5 size-12 text-primary" aria-hidden />
          <h1 id="sign-in-error-title" className="text-2xl font-bold">
            {clockSkew ? "Часовникът на устройството не е верен" : "Входът не беше завършен"}
          </h1>
          {clockSkew ? (
            <div className="mt-3 space-y-3 text-muted-foreground">
              <p>
                Датата и часът на това устройство се различават от реалните,
                затова входът не може да бъде потвърден.
              </p>
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                Устройството показва:{" "}
                <span className="font-semibold text-foreground">
                  {deviceTime.format(new Date())}
                </span>
              </p>
              <p>
                Включете „Автоматична дата и час“ и „Автоматична часова зона“ в
                настройките на устройството и опитайте отново.
              </p>
            </div>
          ) : (
            <p className="mt-3 text-muted-foreground">
              Опитайте да влезете отново. Ще се върнете на същата страница.
            </p>
          )}
          <div className="mt-6 flex flex-col items-center gap-2">
            <Button
              disabled={retrying}
              aria-busy={retrying}
              onClick={() => void retrySignIn()}
            >
              {retrying ? "Отваряме входа…" : "Опитай отново"}
            </Button>
            {/* A stale Logto session would hand back the same failing code;
                ending it lets the next sign-in start from scratch. */}
            <Button variant="ghost" size="sm" onClick={() => void logout()}>
              Изход и вход с нова сесия
            </Button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="py-16 text-center text-muted-foreground" role="status">
      {isLoading ? "Влизане в профила…" : "Пренасочване…"}
    </div>
  );
}
