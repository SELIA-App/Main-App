import { Link, Outlet } from "@tanstack/react-router";
import { isAdmin, useMe } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { Button } from "./ui/button";
import { Logo } from "./Logo";

export function Layout() {
  const { isAuthenticated, login, logout } = useAuth();
  const { data: me } = useMe(isAuthenticated);

  return (
    <div className="min-h-screen">
      {/* brand red frame */}
      <div className="h-1.5 w-full bg-destructive" />

      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link to="/" className="flex items-center">
            <Logo />
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/register">Register</Link>
            </Button>
            {isAdmin(me) ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/admin">Admin</Link>
              </Button>
            ) : null}
            {isAuthenticated ? (
              <Button variant="outline" size="sm" onClick={() => logout()}>
                Sign out
              </Button>
            ) : (
              <Button size="sm" onClick={() => login()}>
                Sign in
              </Button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
