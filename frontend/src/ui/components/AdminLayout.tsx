import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Calendar } from "lucide-react";
import { isAdmin, useMe } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { ModuleSidebarShell } from "./ModuleSidebarShell";
import { BackofficeAccessScreen } from "./BackofficeAccessScreen";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "./ui/sidebar";

const NAV: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
}[] = [
  {
    to: "/admin",
    label: "Събития",
    icon: Calendar,
    match: (p) => p === "/admin" || p.startsWith("/admin/events"),
  },
];

export function AdminLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const authorized = isAuthenticated && isAdmin(me.data);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const accessScreen = isAuthLoading ? (
    <BackofficeAccessScreen state="loading" />
  ) : !isAuthenticated ? (
    <BackofficeAccessScreen
      state="login"
      onLogin={() => login(window.location.pathname + window.location.search)}
    />
  ) : me.isLoading ? (
    <BackofficeAccessScreen state="loading" />
  ) : me.isError ? (
    <BackofficeAccessScreen
      state="error"
      error={me.error}
      onRetry={() => void me.refetch()}
      onLogin={() => login(window.location.pathname + window.location.search)}
      retrying={me.isFetching}
    />
  ) : !authorized ? (
    me.data ? (
      <BackofficeAccessScreen
        state="module-denied"
        moduleId="events"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return (
      <>
        <main className="px-4 py-8 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{accessScreen}</div>
        </main>
      </>
    );
  }

  return (
    <ModuleSidebarShell
      title="Админ"
      nav={
        authorized ? (
          <SidebarGroup>
            <SidebarMenu>
              {NAV.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={active}>
                      <Link to={item.to}>
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ) : null
      }
    >
      <main className="flex-1 min-w-0 max-w-full p-4 lg:p-8">
        <div className="mx-auto w-full max-w-6xl min-w-0">
          <Outlet />
        </div>
      </main>
    </ModuleSidebarShell>
  );
}
