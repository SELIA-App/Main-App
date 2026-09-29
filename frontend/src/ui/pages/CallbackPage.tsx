import { useHandleSignInCallback } from "@logto/react";
import { useRouter } from "@tanstack/react-router";
import { takePostLoginRedirect } from "../hooks/useAuth";

/**
 * Only follow app-internal absolute paths, so the stashed redirect can't be
 * turned into an open redirect (`//evil.com`, `https://…`, protocol-relative).
 */
function safeInternalPath(target: string): string {
  return target.startsWith("/") && !target.startsWith("//") ? target : "/";
}

export function CallbackPage() {
  const router = useRouter();
  const { isLoading } = useHandleSignInCallback(() => {
    // Return the user exactly where they triggered sign-in (path + query),
    // e.g. /register?event=…&step=1 or /admin/events/$slug/participants.
    router.history.push(safeInternalPath(takePostLoginRedirect()));
  });

  return (
    <div className="py-16 text-center text-muted-foreground">
      {isLoading ? "Влизане в профила…" : "Пренасочване…"}
    </div>
  );
}
