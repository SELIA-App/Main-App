import type { ComponentType } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  Bus,
  ClipboardCheck,
  FileSpreadsheet,
  Gavel,
  History,
  LayoutDashboard,
  ListChecks,
  Settings,
  SlidersHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import { useMe } from "@/application/me";
import { EVENT_STATUS_LABELS, EVENT_STATUS_STYLES, type Principal } from "@/core/entities";
import { canReadAudit } from "@/ui/components/accommodation/scopes";
import { Badge } from "@/ui/components/ui/badge";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PageTitle } from "@/ui/components/ui/typography";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

// Absolute `to` paths (not relative) so switching tabs replaces the last
// segment instead of appending to it (e.g. .../participants/scoring).
const TABS: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean;
  /** Hide the tab from principals who couldn't use the page anyway. */
  visible?: (p: Principal | undefined) => boolean;
}[] = [
  { to: "/admin/events/$eventSlug", label: "Преглед", icon: LayoutDashboard, exact: true },
  { to: "/admin/events/$eventSlug/participants", label: "Участници", icon: Users },
  { to: "/admin/events/$eventSlug/admission", label: "Регистратура", icon: ClipboardCheck },
  { to: "/admin/events/$eventSlug/categories", label: "Категории", icon: ListChecks },
  { to: "/admin/events/$eventSlug/scoring", label: "Оценяване", icon: SlidersHorizontal },
  { to: "/admin/events/$eventSlug/jury", label: "Жури", icon: Gavel },
  { to: "/admin/events/$eventSlug/results", label: "Резултати", icon: Trophy },
  { to: "/admin/events/$eventSlug/transport", label: "Транспорт", icon: Bus },
  { to: "/admin/events/$eventSlug/statistics", label: "Статистика", icon: BarChart3 },
  { to: "/admin/events/$eventSlug/exports", label: "Експорт", icon: FileSpreadsheet },
  {
    to: "/admin/events/$eventSlug/audit-log",
    label: "История",
    icon: History,
    visible: canReadAudit,
  },
  { to: "/admin/events/$eventSlug/settings", label: "Настройки", icon: Settings },
];

export function EventScopeLayout() {
  const { event, isLoading, error } = useScopedEvent();
  const me = useMe();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-destructive">
        <h2 className="text-lg font-semibold">Събитието не е намерено</h2>
        <p className="mt-1 text-sm text-destructive/80">
          Събитието, което търсите, не съществува или нямате достъп до него.
        </p>
      </div>
    );
  }

  const visibleTabs = TABS.filter((t) => !t.visible || t.visible(me.data));

  return (
    <div className="space-y-6">
      {/* Event Header Banner */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <PageTitle>{event.name}</PageTitle>
            <Badge variant="outline" className={EVENT_STATUS_STYLES[event.status]}>
              {EVENT_STATUS_LABELS[event.status]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {event.dates.start.toLocaleDateString("bg-BG", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}{" "}
            —{" "}
            {event.dates.end.toLocaleDateString("bg-BG", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav
        aria-label="Секции на събитието"
        className="flex gap-1 overflow-x-auto border-b border-border pb-px"
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              activeOptions={{ exact: tab.exact ?? false }}
              className="flex items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:border-border hover:text-foreground"
              activeProps={{
                className:
                  "flex items-center gap-2 border-b-2 border-primary px-3 py-2 text-sm font-medium whitespace-nowrap text-primary",
              }}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {/* Child Route Content */}
      <Outlet />
    </div>
  );
}
