import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Calendar, Layers, LogIn, UserX } from "lucide-react";
import { isAdmin, useMe } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { DemoBanner } from "./DemoBanner";
import { ModuleSidebarShell } from "./ModuleSidebarShell";
import { Button } from "./ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "./ui/sidebar";
import { Skeleton } from "./ui/skeleton";

const NAV: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}[] = [
  {
    to: "/admin",
    label: "Състезания",
    icon: Calendar,
    match: (p) => p === "/admin" || p.startsWith("/admin/events"),
  },
  {
    to: "/admin/catalog",
    label: "Настройки по подразбиране",
    icon: Layers,
    match: (p) => p.startsWith("/admin/catalog"),
  },
  {
    to: "/admin/empty-accounts",
    label: "Профили без данни",
    icon: UserX,
    match: (p) => p.startsWith("/admin/empty-accounts"),
  },
];

export function AdminLayout() {
  const { isAuthenticated, login } = useAuth();
  const me = useMe(isAuthenticated);
  const authorized = isAuthenticated && isAdmin(me.data);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <ModuleSidebarShell
      title="Админ"
      nav={
        authorized ? (
          <SidebarGroup>
            <SidebarMenu>
              {NAV.map(({ to, label, icon: Icon, match }) => (
                <SidebarMenuItem key={to}>
                  <SidebarMenuButton asChild isActive={match(pathname)}>
                    <Link to={to}>
                      <Icon />
                      <span>{label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ) : null
      }
    >
      <DemoBanner />

      <main className="flex-1 min-w-0 max-w-full p-4 lg:p-8">
        <div className="mx-auto w-full max-w-6xl min-w-0">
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
    </ModuleSidebarShell>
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
          <CardTitle>Вход за администратори</CardTitle>
          <CardDescription>
            Тази конзола е достъпна само за организатори. Влезте с администраторски
            профил, за да продължите.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={onSignIn}>
            <LogIn /> Вход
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
          <CardTitle>Нямате права за достъп</CardTitle>
          <CardDescription>
            В профила ви липсва администраторска роля (manage:events /
            manage:registrations). Задайте я в конзолата на Logto.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <>{children}</>;
}
