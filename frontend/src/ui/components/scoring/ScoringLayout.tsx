import type { ComponentType } from "react";
import { Link, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { Gavel, PackageCheck } from "lucide-react";
import {
  canAccessScoring,
  canManageTurnIn,
  canViewScoringBoard,
  useMe,
} from "@/application/me";
import type { Principal } from "@/core/entities";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import { useAuth } from "@/ui/hooks/useAuth";

const NAV: {
  to: "/scoring" | "/scoring/turn-in";
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (principal: Principal | undefined) => boolean;
}[] = [
  {
    to: "/scoring",
    label: "Оценяване",
    icon: Gavel,
    visible: canViewScoringBoard,
  },
  {
    to: "/scoring/turn-in",
    label: "Предадени работи",
    icon: PackageCheck,
    visible: canManageTurnIn,
  },
];

export function ScoringLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const authorized = isAuthenticated && canAccessScoring(me.data);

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
        moduleId="scoring"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return <main className="mx-auto max-w-3xl px-4 py-10">{accessScreen}</main>;
  }

  if (
    pathname === "/scoring" &&
    !canViewScoringBoard(me.data) &&
    canManageTurnIn(me.data)
  ) {
    return <Navigate to="/scoring/turn-in" replace />;
  }

  return (
    <ModuleSidebarShell
      title="Оценяване"
      nav={
        <SidebarGroup>
          <SidebarMenu>
            {NAV.filter((item) => item.visible(me.data)).map((item) => {
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild isActive={pathname === item.to}>
                    <Link to={item.to}>
                      <Icon className="size-4" />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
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
