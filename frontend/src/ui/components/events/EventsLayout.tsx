import type { ComponentType } from "react";
import {
  Link,
  Navigate,
  Outlet,
  useParams,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import {
  BarChart3,
  Bus,
  Calendar,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  ListChecks,
  Settings,
  UserCog,
  Users,
} from "lucide-react";
import {
  canAccessEvents,
  isOrganizer,
  useMe,
} from "@/application/me";
import type { Principal } from "@/core/entities";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { EventSwitcher } from "@/ui/components/EventSwitcher";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import { useAuth } from "@/ui/hooks/useAuth";
import { cn } from "@/lib/utils";

type EventsPath =
  | "/events/$eventSlug"
  | "/events/$eventSlug/participants"
  | "/events/$eventSlug/categories"
  | "/events/$eventSlug/transport"
  | "/events/$eventSlug/team"
  | "/events/$eventSlug/statistics"
  | "/events/$eventSlug/export"
  | "/events/$eventSlug/history"
  | "/events/$eventSlug/settings";

/**
 * The event's pages, each hidden (and refused) without its permission. The
 * settings page is also the home of the danger zone, so `events:delete` on its
 * own enters the module through it.
 */
const NAV: {
  to: EventsPath;
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (principal: Principal | undefined) => boolean;
}[] = [
  { to: "/events/$eventSlug", label: "Преглед", icon: LayoutDashboard, visible: isOrganizer },
  { to: "/events/$eventSlug/participants", label: "Участници", icon: Users, visible: isOrganizer },
  { to: "/events/$eventSlug/categories", label: "Категории", icon: ListChecks, visible: isOrganizer },
  { to: "/events/$eventSlug/transport", label: "Транспорт", icon: Bus, visible: isOrganizer },
  { to: "/events/$eventSlug/team", label: "Екип", icon: UserCog, visible: isOrganizer },
  { to: "/events/$eventSlug/statistics", label: "Статистика", icon: BarChart3, visible: isOrganizer },
  { to: "/events/$eventSlug/export", label: "Експорт", icon: FileSpreadsheet, visible: isOrganizer },
  { to: "/events/$eventSlug/history", label: "История", icon: History, visible: isOrganizer },
  {
    to: "/events/$eventSlug/settings",
    label: "Настройки",
    icon: Settings,
    visible: canAccessEvents,
  },
];

export function EventsLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const expandedTable = useSearch({ strict: false }).expanded !== undefined;
  const authorized = isAuthenticated && canAccessEvents(me.data);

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
    return <main className="mx-auto max-w-3xl px-4 py-10">{accessScreen}</main>;
  }

  const pathOf = (to: EventsPath) => to.replace("$eventSlug", eventSlug ?? "");
  const current = NAV.find((item) => pathname.replace(/\/$/, "") === pathOf(item.to));
  const denied = Boolean(eventSlug && current && !current.visible(me.data));

  // The event opens on its overview; whoever lacks it lands on their first page.
  const first = NAV.find((item) => item.visible(me.data));
  if (eventSlug && denied && first && pathname.replace(/\/$/, "") === `/events/${eventSlug}`) {
    return <Navigate to={first.to} params={{ eventSlug }} replace />;
  }

  return (
    <ModuleSidebarShell
      title="Събития"
      subtitle={<EventSwitcher moduleId="events" />}
      nav={
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild isActive={pathname.replace(/\/$/, "") === "/events"}>
                <Link to="/events">
                  <Calendar className="size-4" />
                  <span>Всички събития</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            {NAV.filter((item) => eventSlug && item.visible(me.data)).map(
              (item) => {
                const Icon = item.icon;
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={pathname.replace(/\/$/, "") === pathOf(item.to)}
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
      {/* The expanded participant table takes the whole workspace below the top bar. */}
      <main
        className={cn(
          "min-w-0 max-w-full",
          expandedTable && !denied
            ? "flex h-[calc(100svh-3.5rem)] flex-col p-3 lg:p-4"
            : "flex-1 p-4 lg:p-8",
        )}
      >
        <div
          className={cn(
            "w-full min-w-0",
            expandedTable && !denied ? "flex min-h-0 flex-1 flex-col" : "mx-auto max-w-6xl",
          )}
        >
          {denied ? (
            <Card className="max-w-md">
              <CardHeader>
                <CardTitle>Нямате достъп</CardTitle>
                <CardDescription>
                  Нямате право да виждате тази страница.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <Outlet />
          )}
        </div>
      </main>
    </ModuleSidebarShell>
  );
}
