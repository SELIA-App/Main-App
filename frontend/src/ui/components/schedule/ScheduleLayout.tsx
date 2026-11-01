import type { ComponentType } from "react";
import {
  Link,
  Outlet,
  useParams,
  useRouterState,
} from "@tanstack/react-router";
import { CalendarClock, ClipboardList, MapPin, SlidersHorizontal } from "lucide-react";
import {
  canAccessSchedule,
  canEditSchedule,
  isStaff,
  useMe,
} from "@/application/me";
import type { Principal } from "@/core/entities";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { EventSwitcher } from "@/ui/components/EventSwitcher";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import { Card, CardDescription, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { useAuth } from "@/ui/hooks/useAuth";
import { cn } from "@/lib/utils";

type SchedulePath =
  | "/schedule/$eventSlug"
  | "/schedule/$eventSlug/my-tasks"
  | "/schedule/$eventSlug/locations"
  | "/schedule/$eventSlug/settings";

/** The module's pages: the list for everyone, the rest for Staff / editors. */
const NAV: {
  to: SchedulePath;
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (principal: Principal | undefined) => boolean;
}[] = [
  {
    to: "/schedule/$eventSlug",
    label: "Програма",
    icon: CalendarClock,
    visible: canAccessSchedule,
  },
  {
    to: "/schedule/$eventSlug/my-tasks",
    label: "Моите задачи",
    icon: ClipboardList,
    visible: isStaff,
  },
  {
    to: "/schedule/$eventSlug/locations",
    label: "Места",
    icon: MapPin,
    visible: canEditSchedule,
  },
  {
    to: "/schedule/$eventSlug/settings",
    label: "Настройки",
    icon: SlidersHorizontal,
    visible: canEditSchedule,
  },
];

export function ScheduleLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const authorized = isAuthenticated && canAccessSchedule(me.data);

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
        moduleId="schedule"
        principal={me.data}
      />
    ) : (
      <BackofficeAccessScreen state="no-access" />
    )
  ) : null;

  if (accessScreen) {
    return <main className="mx-auto max-w-3xl px-4 py-10">{accessScreen}</main>;
  }

  const pathOf = (to: SchedulePath) => to.replace("$eventSlug", eventSlug ?? "");
  const current = NAV.find((item) => pathname === pathOf(item.to));
  const denied = Boolean(eventSlug && current && !current.visible(me.data));
  // The editor's Програма has the team panel beside the day, so it takes the full width.
  const wide = current?.to === "/schedule/$eventSlug" && canEditSchedule(me.data);

  return (
    <ModuleSidebarShell
      title="Програма"
      subtitle={<EventSwitcher moduleId="schedule" />}
      nav={
        <SidebarGroup>
          <SidebarMenu>
            {NAV.filter(
              (item) => eventSlug && item.visible(me.data),
            ).map((item) => {
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === pathOf(item.to)}
                  >
                    <Link to={item.to} params={{ eventSlug: eventSlug! }}>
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
        <div className={cn("mx-auto w-full min-w-0", !wide && "max-w-4xl")}>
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
