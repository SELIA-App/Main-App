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
  Award,
  Gavel,
  Medal,
  ListOrdered,
  ListPlus,
  PackageCheck,
  SlidersHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import {
  canAccessScoring,
  canManageCertificates,
  canWatchAllScoring,
  canManageGroups,
  canManageParticipations,
  canManageTurnIn,
  canViewScoringBoard,
  isScoringAdmin,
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

type ScoringPath =
  | "/scoring/$eventSlug/table"
  | "/scoring/$eventSlug/ranking"
  | "/scoring/$eventSlug/awards"
  | "/scoring/$eventSlug/turn-in"
  | "/scoring/$eventSlug/groups"
  | "/scoring/$eventSlug/additional-categories"
  | "/scoring/$eventSlug/certificates"
  | "/scoring/$eventSlug/setup"
  | "/scoring/$eventSlug/jury";

/** The module's pages, each hidden (and refused) without its permission. */
const NAV: {
  to: ScoringPath;
  label: string;
  icon: ComponentType<{ className?: string }>;
  visible: (principal: Principal | undefined) => boolean;
}[] = [
  {
    to: "/scoring/$eventSlug/table",
    label: "Оценяване",
    icon: Gavel,
    visible: canViewScoringBoard,
  },
  {
    to: "/scoring/$eventSlug/ranking",
    label: "Класиране",
    icon: Trophy,
    visible: canViewScoringBoard,
  },
  {
    to: "/scoring/$eventSlug/awards",
    label: "Награждаване",
    icon: Medal,
    visible: canWatchAllScoring,
  },
  {
    to: "/scoring/$eventSlug/turn-in",
    label: "Предадени работи",
    icon: PackageCheck,
    visible: canManageTurnIn,
  },
  {
    to: "/scoring/$eventSlug/groups",
    label: "Групи участници",
    icon: Users,
    visible: canManageGroups,
  },
  {
    to: "/scoring/$eventSlug/additional-categories",
    label: "Допълнителни категории",
    icon: ListPlus,
    visible: canManageParticipations,
  },
  {
    to: "/scoring/$eventSlug/certificates",
    label: "Сертификати",
    icon: Award,
    visible: canManageCertificates,
  },
  {
    to: "/scoring/$eventSlug/jury",
    label: "Жури",
    icon: ListOrdered,
    visible: isScoringAdmin,
  },
  {
    to: "/scoring/$eventSlug/setup",
    label: "Настройка",
    icon: SlidersHorizontal,
    visible: isScoringAdmin,
  },
];

export function ScoringLayout() {
  const { isAuthenticated, isLoading: isAuthLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const expandedSearch = useSearch({ strict: false }) as { expanded?: unknown };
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

  const pathOf = (to: ScoringPath) => to.replace("$eventSlug", eventSlug ?? "");
  const current = NAV.find((item) => pathname === pathOf(item.to));
  const denied = Boolean(eventSlug && current && !current.visible(me.data));
  // The expanded view of the board and of the certificates takes the whole
  // workspace below the top bar, the module's menu closed.
  const expandedBoard =
    !denied &&
    expandedSearch.expanded === true &&
    (pathname === pathOf("/scoring/$eventSlug/table") ||
      pathname === pathOf("/scoring/$eventSlug/certificates"));

  // The module opens on the board; whoever lacks it lands on their first page.
  const first = NAV.find((item) => item.visible(me.data));
  if (eventSlug && pathname === pathOf(NAV[0]!.to) && denied && first) {
    return <Navigate to={first.to} params={{ eventSlug }} replace />;
  }

  return (
    <ModuleSidebarShell
      title="Оценяване"
      subtitle={<EventSwitcher moduleId="scoring" />}
      collapsed={expandedBoard}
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
      <main
        className={cn(
          "min-w-0 max-w-full",
          expandedBoard
            ? "flex h-[calc(100svh-3.5rem)] flex-col p-3 lg:p-4"
            : "flex-1 p-4 lg:p-8",
        )}
      >
        <div
          className={cn(
            "w-full min-w-0",
            expandedBoard ? "flex min-h-0 flex-1 flex-col" : "mx-auto max-w-6xl",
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
