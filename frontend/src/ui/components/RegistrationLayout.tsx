import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, LogIn, LogOut, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "../hooks/useAuth";
import { Button } from "./ui/button";
import { LogoMark } from "./Logo";

/**
 * Participant-facing shell: light, friendly, with the SELIA mark and name.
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
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const dashboardActive = pathname === "/me" || pathname.startsWith("/me/");
  const profileActive = pathname === "/account" || pathname.startsWith("/account/");

  const navLinkClass = (active: boolean) => cn(
    "registration-nav-action registration-nav-link",
    active && "registration-nav-link--active",
  );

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
            <LogoMark className="registration-nav-logo-mark" />
            <span className="registration-nav-logo-text">SELIA</span>
          </Link>
          <nav className="registration-nav-actions" aria-label="Профил и настройки">
            {isAuthenticated ? (
              <>
                <Button asChild variant="ghost" size="sm" className={navLinkClass(dashboardActive)}>
                  <Link to="/me" aria-label="Табло" title="Табло" aria-current={dashboardActive ? "page" : undefined}>
                    <LayoutDashboard aria-hidden="true" className="size-4" />
                    <span className="registration-nav-action-label">Табло</span>
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm" className={navLinkClass(profileActive)}>
                  <Link to="/account" aria-label="Профил" title="Профил" aria-current={profileActive ? "page" : undefined}>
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
