import { Link } from "@tanstack/react-router";
import { ClipboardCheck, Users } from "lucide-react";
import { useEventParticipants } from "@/application/registrations";
import { REGISTRATION_STATUS_LABELS } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { SectionCard } from "@/ui/components/ui/section-card";
import { StatTile } from "@/ui/components/ui/stat-tile";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventOverviewPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const rows = participants.data ?? [];
  const loading = participants.isLoading;

  const confirmed = rows.filter(
    (p) => p.registration.status === "confirmed",
  ).length;
  const attended = rows.filter((p) => p.registration.attended).length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Event" title="Overview" />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Registrations" value={loading ? "…" : rows.length} />
        <StatTile
          label={REGISTRATION_STATUS_LABELS.confirmed}
          value={loading ? "…" : confirmed}
          tone="success"
        />
        <StatTile
          label="Checked in"
          value={loading ? "…" : attended}
          tone="muted"
        />
      </div>

      <SectionCard title="Schedule">
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <Detail
            label="Runs"
            value={`${formatDateTime(event?.startsAt ?? null)} → ${formatDateTime(event?.endsAt ?? null)}`}
          />
          <Detail
            label="Registration"
            value={`${formatDateTime(event?.registrationOpensAt ?? null)} → ${formatDateTime(event?.registrationClosesAt ?? null)}`}
          />
        </div>
      </SectionCard>

      <SectionCard title="Quick actions">
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link
              to="/admin/events/$eventSlug/participants"
              params={{ eventSlug }}
            >
              <Users className="h-4 w-4" /> Participants
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link
              to="/admin/events/$eventSlug/admission"
              params={{ eventSlug }}
            >
              <ClipboardCheck className="h-4 w-4" /> Admission
            </Link>
          </Button>
        </div>
      </SectionCard>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.05em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-medium">{value}</p>
    </div>
  );
}
