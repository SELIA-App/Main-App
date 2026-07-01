import { useHandleSignInCallback } from "@logto/react";
import { useNavigate } from "@tanstack/react-router";
import { takePostLoginRedirect } from "../hooks/useAuth";

export function CallbackPage() {
  const navigate = useNavigate();
  const { isLoading } = useHandleSignInCallback(() => {
    const target = takePostLoginRedirect();
    // Allowlist to the app's routes (typed navigation).
    navigate({
      to:
        target === "/admin"
          ? "/admin"
          : target === "/register"
            ? "/register"
            : "/",
    });
  });

  return (
    <div className="py-16 text-center text-muted-foreground">
      {isLoading ? "Signing you in…" : "Redirecting…"}
    </div>
  );
}
