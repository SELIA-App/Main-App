import { useState, type ComponentType } from "react";
import { Link, Outlet } from "@tanstack/react-router";
import {
  Bus,
  ClipboardCheck,
  FileSpreadsheet,
  Gavel,
  LayoutDashboard,
  ListChecks,
  Settings,
  SlidersHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import { EVENT_STATUS_STYLES } from "@/core/entities";
import { useCategories } from "@/application/events";
import { useEventParticipants } from "@/application/registrations";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PageTitle } from "@/ui/components/ui/typography";
import { ExportParticipantsDialog } from "@/ui/components/admin/ExportParticipantsDialog";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";


// Absolute `to` paths (not relative) so switching tabs replaces the last
// segment instead of appending to it (e.g. .../participants/scoring).
const TABS: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean;
}[] = [
  { to: "/admin/events/$eventSlug", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/events/$eventSlug/participants", label: "Participants", icon: Users },
  { to: "/admin/events/$eventSlug/admission", label: "Admission", icon: ClipboardCheck },
  { to: "/admin/events/$eventSlug/categories", label: "Categories", icon: ListChecks },
  { to: "/admin/events/$eventSlug/scoring", label: "Scoring", icon: SlidersHorizontal },
  { to: "/admin/events/$eventSlug/jury", label: "Jury", icon: Gavel },
  { to: "/admin/events/$eventSlug/results", label: "Results", icon: Trophy },
  { to: "/admin/events/$eventSlug/transport", label: "Transport", icon: Bus },
  { to: "/admin/events/$eventSlug/settings", label: "Settings", icon: Settings },
];

/**
 * Scoped workspace for a single event. Everything under
 * `/admin/events/$eventSlug` runs in this event's context — the child pages read
 * the event from the route (via `useScopedEvent`), so none of them ask the
 * admin to pick an event again.
 */
export function EventScopeLayout() {
  const { eventSlug, eventId, event, isLoading } = useScopedEvent();
  const [exportOpen, setExportOpen] = useState(false);
  const categories = useCategories(eventId || undefined);
  const participants = useEventParticipants(eventId || undefined);

  return (
    <div>
      <div className="mb-6">
        <Link
          to="/admin"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← All events
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-8 w-48" />
            ) : (
              <PageTitle>{event?.name ?? "Unknown event"}</PageTitle>
            )}
            {event ? (
              <Badge className={EVENT_STATUS_STYLES[event.status]}>
                {event.status}
              </Badge>
            ) : null}
          </div>

          {event && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExportOpen(true)}
              className="gap-2 font-medium border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/30 shadow-2xs"
            >
              <FileSpreadsheet className="size-4 text-emerald-600" />
              Експорт в Excel
            </Button>
          )}
        </div>
      </div>

      <nav className="mb-6 flex flex-wrap gap-1 border-b">
        {TABS.map(({ to, label, icon: Icon, exact }) => (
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

      {eventId && (
        <ExportParticipantsDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          eventId={eventId}
          eventSlug={eventSlug}
          eventName={event?.name}
          categories={categories.data ?? []}
          participants={participants.data ?? []}
        />
      )}
    </div>
  );
}

