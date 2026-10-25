import { useHandleSignInCallback } from "@logto/react";
import { useRouter } from "@tanstack/react-router";
import {
  CircleSlash,
  Clock,
  KeyRound,
  Lock,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  peekPostLoginRedirect,
  takePostLoginRedirect,
} from "@/infrastructure/auth/postLoginRedirect";
import { clearSessionExpired } from "@/infrastructure/auth/sessionExpiry";
import {
  classifySignInError,
  fetchServerTime,
  signInErrorCode,
  type SignInFailure,
} from "@/infrastructure/auth/signInError";
import { Button } from "@/ui/components/ui/button";
import { useAuth } from "@/ui/hooks/useAuth";

const FAILURES: Record<
  Exclude<SignInFailure, "clock">,
  { icon: LucideIcon; title: string; body: string }
> = {
  cancelled: {
    icon: CircleSlash,
    title: "Входът беше прекъснат",
    body: "Входът беше отказан или прекъснат, преди да завърши. Опитайте отново.",
  },
  session_lost: {
    icon: KeyRound,
    title: "Входът не беше завършен",
    body: "Този браузър не намира започнатия вход — например ако е отворен в друг раздел или браузър или данните на сайта са изчистени. Опитайте отново оттук.",
  },
  code_rejected: {
    icon: KeyRound,
    title: "Връзката за вход вече е използвана",
    body: "Връзката за вход е изтекла или вече е използвана — например ако страницата е презаредена. Опитайте отново.",
  },
  network: {
    icon: WifiOff,
    title: "Няма връзка със сървъра за вход",
    body: "Проверете интернет връзката си и опитайте отново.",
  },
  insecure: {
    icon: Lock,
    title: "Страницата не е отворена през защитена връзка",
    body: `Входът работи само през https. Отворете https://${window.location.host} и опитайте отново.`,
  },
  unknown: {
    icon: KeyRound,
    title: "Входът не беше завършен",
    body: "Опитайте да влезете отново. Ще се върнете на същата страница.",
  },
};

const dateTime = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "47 минути" / "3 часа и 5 минути" */
function formatSkew(ms: number): string {
  const minutes = Math.round(Math.abs(ms) / 60_000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const min = (n: number) => `${n} ${n === 1 ? "минута" : "минути"}`;
  if (hours === 0) return min(rest);
  const h = `${hours} ${hours === 1 ? "час" : "часа"}`;
  return rest === 0 ? h : `${h} и ${min(rest)}`;
}

/**
 * The SDK checks the ID token's `iat`/`exp` against the device clock (5 min
 * tolerance), so a phone or PC with a wrong clock or time zone fails every
 * sign-in — and retrying just loops, since each new token carries the same
 * server time. Only fixing the clock helps, so show both clocks.
 */
function ClockSkewHelp() {
  const [serverOffset, setServerOffset] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let cancelled = false;
    void fetchServerTime().then((server) => {
      if (!cancelled && server) setServerOffset(server.getTime() - Date.now());
    });
    const interval = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="mt-3 space-y-3 text-muted-foreground">
      <p>
        Датата и часът на това устройство се различават от реалните, затова
        входът не може да бъде потвърден.
      </p>
      <dl className="space-y-1 rounded-lg bg-muted px-3 py-2 text-left text-sm">
        <div className="flex justify-between gap-3">
          <dt>Устройството:</dt>
          <dd className="font-semibold text-foreground">
            {dateTime.format(new Date(now))}
          </dd>
        </div>
        {serverOffset !== null ? (
          <>
            <div className="flex justify-between gap-3">
              <dt>Точно време:</dt>
              <dd className="font-semibold text-foreground">
                {dateTime.format(new Date(now + serverOffset))}
              </dd>
            </div>
            {Math.abs(serverOffset) >= 60_000 ? (
              <div className="flex justify-between gap-3">
                <dt>Разлика:</dt>
                <dd className="font-semibold text-destructive">
                  {serverOffset < 0 ? "избързва" : "изостава"} с{" "}
                  {formatSkew(serverOffset)}
                </dd>
              </div>
            ) : null}
          </>
        ) : null}
      </dl>
      <p>
        Включете „Автоматична дата и час“ и „Автоматична часова зона“ в
        настройките на устройството и опитайте отново.
      </p>
    </div>
  );
}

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
    // A stall means the SDK found no sign-in to finish for this callback.
    const failure: SignInFailure = error
      ? classifySignInError(error)
      : stalled
        ? "session_lost"
        : "unknown";
    const view = failure === "clock" ? null : FAILURES[failure];
    const Icon = view?.icon ?? Clock;
    const code = signInErrorCode(error);
    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
        <section
          aria-labelledby="sign-in-error-title"
          role="alert"
          className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg"
        >
          <Icon className="mx-auto mb-5 size-12 text-primary" aria-hidden />
          <h1 id="sign-in-error-title" className="text-2xl font-bold">
            {view?.title ?? "Часовникът на устройството не е верен"}
          </h1>
          {view ? (
            <p className="mt-3 text-muted-foreground">{view.body}</p>
          ) : (
            <ClockSkewHelp />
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
          {code ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Код на грешката: <span className="font-mono">{code}</span>
            </p>
          ) : null}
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
