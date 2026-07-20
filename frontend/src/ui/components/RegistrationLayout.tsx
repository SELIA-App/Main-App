import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, LogIn, LogOut, UserRound } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Button } from "./ui/button";
import { Logo } from "./Logo";
import { DemoBanner } from "./DemoBanner";

/**
 * Participant-facing shell: light, friendly, "SELIA" brand.
 * Auth lives inside this flow — sign-in returns to /register.
 */
export function RegistrationLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated, login, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <div className="h-1.5 w-full bg-destructive" />

      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/me">
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Табло</span>
              </Link>
            </Button>
            {isAuthenticated ? (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/account">
                    <UserRound className="h-4 w-4" />
                    <span className="hidden sm:inline">Профил</span>
                  </Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => logout()}>
                  <LogOut className="h-4 w-4" />
                  Изход
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => login("/register")}>
                <LogIn className="h-4 w-4" />
                Вход
              </Button>
            )}
          </div>
        </div>
      </header>

      <DemoBanner />

      <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
    </div>
  );
}
