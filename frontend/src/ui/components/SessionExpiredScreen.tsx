import { KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/ui/hooks/useAuth";
import { Button } from "./ui/button";

export function SessionExpiredScreen() {
  const { login } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [signInFailed, setSignInFailed] = useState(false);

  useEffect(() => {
    if (!signingIn) return;
    // The Logto hook stores errors globally and can still receive errors from
    // older requests while sign-in is navigating. A delayed fallback avoids
    // briefly claiming that sign-in failed when the redirect is succeeding.
    const timeout = window.setTimeout(() => {
      setSigningIn(false);
      setSignInFailed(true);
    }, 15_000);
    return () => window.clearTimeout(timeout);
  }, [signingIn]);

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setSignInFailed(false);

    try {
      await login(window.location.pathname + window.location.search + window.location.hash);
    } catch {
      setSignInFailed(true);
      setSigningIn(false);
    }
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
      <section
        aria-labelledby="session-expired-title"
        role="alert"
        className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg"
      >
        <KeyRound className="mx-auto mb-5 size-12 text-primary" aria-hidden />
        <h1 id="session-expired-title" className="text-2xl font-bold">
          Сесията ви е изтекла
        </h1>
        <p className="mt-3 text-muted-foreground">
          Влезте отново, за да продължите от същата страница.
        </p>
        {signInFailed ? (
          <p className="mt-4 text-sm font-medium text-destructive" role="alert">
            Входът се бави. Проверете връзката си и опитайте отново.
          </p>
        ) : null}
        <Button
          className="mt-6"
          disabled={signingIn}
          aria-busy={signingIn}
          onClick={() => void handleSignIn()}
        >
          {signingIn ? "Отваряме входа…" : "Влез отново"}
        </Button>
      </section>
    </main>
  );
}
