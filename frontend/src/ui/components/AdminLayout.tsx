import type { ComponentType } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import {
  ArrowLeft,
  Calendar,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Users,
} from "lucide-react";
import { isAdmin, useMe } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { DemoBanner } from "./DemoBanner";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Skeleton } from "./ui/skeleton";

const NAV: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean;
}[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/events", label: "Events", icon: Calendar },
  { to: "/admin/catalog", label: "Catalog", icon: Layers },
  { to: "/admin/participants", label: "Participants", icon: Users },
];

export function AdminLayout() {
  const { isAuthenticated, login, logout } = useAuth();
  const me = useMe(isAuthenticated);
  const authorized = isAuthenticated && isAdmin(me.data);

  return (
    <div className="flex min-h-screen bg-muted/30 text-foreground">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex items-center gap-2.5 border-b px-5 py-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-black text-primary-foreground">
            A
          </span>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight">SELIA</div>
            <div className="text-[11px] uppercase tracking-widest text-muted-foreground">
              Console
            </div>
          </div>
        </div>

        {authorized ? (
          <nav className="flex-1 space-y-1 p-3">
            {NAV.map(({ to, label, icon: Icon, exact }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: Boolean(exact) }}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                activeProps={{
                  className:
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium bg-primary/10 text-primary",
                }}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </nav>
        ) : (
          <div className="flex-1" />
        )}

        <div className="space-y-1 border-t p-3">
          {isAuthenticated ? (
            <button
              onClick={() => logout()}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <LogOut className="h-4 w-4" /> Изход
            </button>
          ) : (
            <button
              onClick={() => login("/admin")}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <LogIn className="h-4 w-4" /> Вход
            </button>
          )}
          <Link
            to="/"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Изход към таблото
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />

        {/* Mobile brand strip */}
        <div className="flex items-center justify-between border-b bg-card px-4 py-3 md:hidden">
          <span className="text-sm font-bold">SELIA Console</span>
          {isAuthenticated ? (
            <button onClick={() => logout()} className="text-sm text-muted-foreground">
              Изход
            </button>
          ) : (
            <button onClick={() => login("/admin")} className="text-sm text-muted-foreground">
              Вход
            </button>
          )}
        </div>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-5xl">
            <AdminGate
              authorized={authorized}
              loading={me.isLoading}
              authenticated={isAuthenticated}
              onSignIn={() => login("/admin")}
            >
              <Outlet />
            </AdminGate>
          </div>
        </main>
      </div>
    </div>
  );
}

function AdminGate({
  authenticated,
  authorized,
  loading,
  onSignIn,
  children,
}: {
  authenticated: boolean;
  authorized: boolean;
  loading: boolean;
  onSignIn: () => void;
  children: React.ReactNode;
}) {
  if (!authenticated) {
    return (
      <Card className="mx-auto max-w-md">
        <CardHeader>
          <CardTitle>Administrator sign in</CardTitle>
          <CardDescription>
            This console is restricted to organizers. Sign in with an admin
            account to continue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={onSignIn}>
            <LogIn className="h-4 w-4" /> Sign in
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!authorized) {
    return (
      <Card className="mx-auto max-w-md border-destructive">
        <CardHeader>
          <CardTitle>Not authorized</CardTitle>
          <CardDescription>
            Your account lacks the admin role (manage:events /
            manage:registrations). Assign it in the Logto console.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <>{children}</>;
}
