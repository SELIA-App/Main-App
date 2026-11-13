import type { ComponentType } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  FileSignature,
  GraduationCap,
  History,
  Hotel,
  Layers,
  MailCheck,
  UserCog,
  UserX,
} from "lucide-react";
import { canAdministerSystem, useMe } from "@/application/me";
import { useAuth } from "../hooks/useAuth";
import { BackofficeAccessScreen } from "./BackofficeAccessScreen";
import { ModuleSidebarShell } from "./ModuleSidebarShell";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "./ui/sidebar";

const NAV: {
  to:
    | "/system/schools"
    | "/system/event-types"
    | "/system/hotels"
    | "/system/users"
    | "/system/empty-accounts"
    | "/system/work-declarations"
    | "/system/history"
    | "/system/logto-notifications";
  label: string;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { to: "/system/schools", label: "Училища", icon: GraduationCap },
  { to: "/system/event-types", label: "Типове събития", icon: Layers },
  { to: "/system/hotels", label: "Хотели", icon: Hotel },
  { to: "/system/users", label: "Потребители с роли", icon: UserCog },
  {
    to: "/system/empty-accounts",
    label: "Акаунти без регистрации",
    icon: UserX,
  },
  {
    to: "/system/work-declarations",
    label: "Служебни декларации",
    icon: FileSignature,
  },
  { to: "/system/history", label: "История", icon: History },
  {
    to: "/system/logto-notifications",
    label: "Известия от Logto",
    icon: MailCheck,
  },
];

/**
 * The System module (`system:admin`): setup that belongs to no event, and the
 * history across all of them. Not event-bound, so no event picker.
 */
export function SystemLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const authorized = isAuthenticated && canAdministerSystem(me.data);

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
        moduleId="system"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return (
      <main className="px-4 py-8 lg:px-8">
        <div className="mx-auto w-full max-w-6xl">{accessScreen}</div>
      </main>
    );
  }

  return (
    <ModuleSidebarShell
      title="Система"
      nav={
        <SidebarGroup>
          <SidebarMenu>
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith(item.to)}
                  >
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
