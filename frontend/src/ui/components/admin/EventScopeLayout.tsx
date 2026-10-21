import type { ComponentType } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import {
  Award,
  BarChart3,
  Bus,
  ClipboardCheck,
  FileSpreadsheet,
  Gavel,
  History,
  Hotel,
  LayoutDashboard,
  ListChecks,
  Settings,
  SlidersHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import { useMe } from "@/application/me";
import {
  EVENT_STATUS_LABELS,
  EVENT_STATUS_STYLES,
  type Principal,
} from "@/core/entities";
import {
  canManageAccommodation,
  canReadAudit,
} from "@/ui/components/accommodation/scopes";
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
  {
    to: "/admin/events/$eventSlug",
    label: "Преглед",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    to: "/admin/events/$eventSlug/participants",
    label: "Участници",
    icon: Users,
  },
  {
    to: "/admin/events/$eventSlug/admission",
    label: "Регистратура",
    icon: ClipboardCheck,
  },
  {
    to: "/admin/events/$eventSlug/categories",
    label: "Категории",
    icon: ListChecks,
  },
  {
    to: "/admin/events/$eventSlug/scoring",
    label: "Оценяване",
    icon: SlidersHorizontal,
  },
  { to: "/admin/events/$eventSlug/jury", label: "Жури", icon: Gavel },
  { to: "/admin/events/$eventSlug/results", label: "Резултати", icon: Trophy },
  { to: "/admin/events/$eventSlug/certificates", label: "Сертификати", icon: Award },
  { to: "/admin/events/$eventSlug/transport", label: "Транспорт", icon: Bus },
  {
    to: "/admin/events/$eventSlug/hotels",
    label: "Хотели",
    icon: Hotel,
    visible: canManageAccommodation,
  },
  {
    to: "/admin/events/$eventSlug/statistics",
    label: "Статистика",
    icon: BarChart3,
  },
  {
    to: "/admin/events/$eventSlug/exports",
    label: "Експорт",
    icon: FileSpreadsheet,
  },
  {
    to: "/admin/events/$eventSlug/audit-log",
    label: "История",
    icon: History,
    visible: canReadAudit,
  },
  {
    to: "/admin/events/$eventSlug/settings",
    label: "Настройки",
    icon: Settings,
  },
];

/**
 * Scoped workspace for a single event. Everything under
 * `/admin/events/$eventSlug` runs in this event's context — the child pages read
 * the event from the route (via `useScopedEvent`), so none of them ask the
 * admin to pick an event again.
 */
export function EventScopeLayout() {
  const { eventSlug, event, isLoading } = useScopedEvent();
  const me = useMe();
  const tabs = TABS.filter((tab) => !tab.visible || tab.visible(me.data));

  return (
    <div className="w-full min-w-0">
      <div className="mb-6">
        <Link
          to="/admin"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Всички събития
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-8 w-48" />
            ) : (
              <PageTitle>{event?.name ?? "Неизвестно събитие"}</PageTitle>
            )}
            {event ? (
              <Badge className={EVENT_STATUS_STYLES[event.status]}>
                {EVENT_STATUS_LABELS[event.status]}
              </Badge>
            ) : null}
          </div>
        </div>
      </div>

      <nav className="mb-6 flex flex-wrap gap-1 border-b">
        {tabs.map(({ to, label, icon: Icon, exact }) => (
          <Link
            key={to}
            to={to}
            params={{ eventSlug }}
            activeOptions={{ exact: Boolean(exact) }}
            className="flex items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            activeProps={{
              className:
                "flex items-center gap-2 border-b-2 border-primary px-3 py-2 text-sm font-medium text-primary",
            }}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
