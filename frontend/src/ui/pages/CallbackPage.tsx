import { useHandleSignInCallback } from "@logto/react";
import { useNavigate } from "@tanstack/react-router";

export function CallbackPage() {
  const navigate = useNavigate();
  const { isLoading } = useHandleSignInCallback(() => {
    navigate({ to: "/register" });
  });

  return (
    <div className="py-16 text-center text-muted-foreground">
      {isLoading ? "Signing you in…" : "Redirecting…"}
    </div>
  );
}
