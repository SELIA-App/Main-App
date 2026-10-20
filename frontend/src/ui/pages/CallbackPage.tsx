import { useHandleSignInCallback } from "@logto/react";
import { useRouter } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import {
  peekPostLoginRedirect,
  takePostLoginRedirect,
} from "@/infrastructure/auth/postLoginRedirect";
import { clearSessionExpired } from "@/infrastructure/auth/sessionExpiry";
import { Button } from "@/ui/components/ui/button";
import { useAuth } from "@/ui/hooks/useAuth";

export function CallbackPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const [stalled, setStalled] = useState(false);
  const hasCallbackParameters = new URLSearchParams(window.location.search).has("state");
  const { isLoading, error } = useHandleSignInCallback(() => {
    // A 401 is latched until a complete authentication round-trip succeeds.
    // Clear it here, while the new Logto credentials are already installed.
    clearSessionExpired();
    // Return the user exactly where they triggered sign-in (path + query),
    // e.g. /register?event=…&step=1 or /admin/events/$slug/participants.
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
    return (
      <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
        <section
          aria-labelledby="sign-in-error-title"
          role="alert"
          className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg"
        >
          <KeyRound className="mx-auto mb-5 size-12 text-primary" aria-hidden />
          <h1 id="sign-in-error-title" className="text-2xl font-bold">
            Входът не беше завършен
          </h1>
          <p className="mt-3 text-muted-foreground">
            Опитайте да влезете отново. Ще се върнете на същата страница.
          </p>
          <Button
            className="mt-6"
            disabled={retrying}
            aria-busy={retrying}
            onClick={() => void retrySignIn()}
          >
            {retrying ? "Отваряме входа…" : "Опитай отново"}
          </Button>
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
