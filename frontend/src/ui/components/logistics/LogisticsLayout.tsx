import type { ComponentType } from "react";
import {
  Link,
  Navigate,
  Outlet,
  useParams,
  useRouterState,
} from "@tanstack/react-router";
import { ArrowLeftRight, Bus, BusFront, Wallet } from "lucide-react";
import { useMe } from "@/application/me";
import type { Principal } from "@/core/entities";
import {
  canManageBoarding,
  canManageBuses,
} from "@/ui/components/accommodation/scopes";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { EventSwitcher } from "@/ui/components/EventSwitcher";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import { useAuth } from "@/ui/hooks/useAuth";

type LogisticsPath =
  | "/logistics/$eventSlug/buses"
  | "/logistics/$eventSlug/assignment"
  | "/logistics/$eventSlug/boarding"
  | "/logistics/$eventSlug/in-bus";

/** The Logistics pages (plan §5), each hidden without its permission. */
const NAV: {
  to: LogisticsPath;
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (principal: Principal | undefined) => boolean;
}[] = [
  { to: "/logistics/$eventSlug/buses", label: "Автобуси", icon: Bus, visible: canManageBuses },
  {
    to: "/logistics/$eventSlug/assignment",
    label: "Разпределение",
    icon: ArrowLeftRight,
    visible: canManageBuses,
  },
  {
    to: "/logistics/$eventSlug/boarding",
    label: "Качване в автобус",
    icon: BusFront,
    visible: canManageBoarding,
  },
  {
    to: "/logistics/$eventSlug/in-bus",
    label: "В автобуса",
    icon: Wallet,
    visible: canManageBoarding,
  },
];

export function LogisticsLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const authorized = isAuthenticated && canManageBoarding(me.data);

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
        moduleId="logistics"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return <main className="mx-auto max-w-3xl px-4 py-10">{accessScreen}</main>;
  }

  // The module's own root opens the first page the caller may use.
  if (eventSlug && pathname.replace(/\/$/, "") === `/logistics/${eventSlug}`) {
    const first = NAV.find((item) => item.visible(me.data));
    if (first) {
      return <Navigate to={first.to} params={{ eventSlug }} replace />;
    }
  }

  return (
    <ModuleSidebarShell
      title="Логистика"
      subtitle={<EventSwitcher moduleId="logistics" />}
      nav={
        <SidebarGroup>
          <SidebarMenu>
            {NAV.filter((item) => eventSlug && item.visible(me.data)).map(
              (item) => {
                const Icon = item.icon;
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={
                        pathname === item.to.replace("$eventSlug", eventSlug!)
                      }
                    >
                      <Link to={item.to} params={{ eventSlug: eventSlug! }}>
                        <Icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              },
            )}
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
