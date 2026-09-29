import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, LogIn, LogOut, UserRound } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Button } from "./ui/button";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Participant-facing shell: light, friendly, "SELIA" brand.
 * Auth lives inside this flow — sign-in returns to /register.
 */
export function RegistrationLayout({
  children,
  photoBackground = false,
  recitalTheme = false,
  dashboardTheme = false,
}: {
  children: ReactNode;
  photoBackground?: boolean;
  recitalTheme?: boolean;
  dashboardTheme?: boolean;
}) {
  const { isAuthenticated, login, logout } = useAuth();

  return (
    <div className={[
      "registration-shell",
      photoBackground && "registration-shell--photo",
      recitalTheme && "registration-shell--recital",
      dashboardTheme && "registration-shell--dashboard",
    ].filter(Boolean).join(" ")}>
      <div className="registration-brand-strip w-full" />

      <header className="registration-header border-b">
        <div className="registration-nav-inner mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-8">
          <Link to="/me" className="registration-nav-brand" aria-label="Към таблото">
            <h3 className="registration-nav-logo-text">SELIA</h3>
          </Link>
          <nav className="registration-nav-actions" aria-label="Профил и настройки">
            <span className="registration-nav-theme"><ThemeToggle /></span>
            {isAuthenticated ? (
              <>
                <Button asChild variant="ghost" size="sm" className="registration-nav-action registration-nav-dashboard">
                  <Link to="/me" aria-label="Табло" title="Табло">
                    <LayoutDashboard aria-hidden="true" className="size-4" />
                    <span className="registration-nav-action-label registration-nav-dashboard-label">Табло</span>
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm" className="registration-nav-action registration-nav-profile">
                  <Link to="/account" aria-label="Профил">
                    <UserRound aria-hidden="true" className="size-4" />
                    <span className="registration-nav-action-label">Профил</span>
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="registration-nav-action registration-nav-logout" onClick={() => logout()} aria-label="Изход">
                  <LogOut aria-hidden="true" className="size-4" />
                  <span className="registration-nav-action-label">Изход</span>
                </Button>
              </>
            ) : (
              <Button size="sm" className="registration-nav-action registration-nav-login" onClick={() => login("/register")} aria-label="Вход">
                <LogIn aria-hidden="true" className="size-4" />
                <span className="registration-nav-action-label">Вход</span>
              </Button>
            )}
          </nav>
        </div>
      </header>

      <main className="registration-content mx-auto max-w-6xl px-4 py-10 lg:px-8 lg:py-14">{children}</main>
    </div>
  );
}
