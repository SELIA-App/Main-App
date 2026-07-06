import { Link } from "@tanstack/react-router";
import { ClipboardCheck, Users } from "lucide-react";
import { useEventParticipants } from "@/application/registrations";
import { REGISTRATION_STATUS_LABELS } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventOverviewPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const rows = participants.data ?? [];

  const confirmed = rows.filter(
    (p) => p.registration.status === "confirmed",
  ).length;
  const attended = rows.filter((p) => p.registration.attended).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Registrations" value={participants.isLoading ? "…" : rows.length} />
        <Stat
          label={REGISTRATION_STATUS_LABELS.confirmed}
          value={participants.isLoading ? "…" : confirmed}
        />
        <Stat label="Checked in" value={participants.isLoading ? "…" : attended} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label="Runs" value={`${formatDateTime(event?.startsAt ?? null)} → ${formatDateTime(event?.endsAt ?? null)}`} />
          <Detail
            label="Registration"
            value={`${formatDateTime(event?.registrationOpensAt ?? null)} → ${formatDateTime(event?.registrationClosesAt ?? null)}`}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/admin/events/$eventSlug/participants" params={{ eventSlug }}>
              <Users className="h-4 w-4" /> Participants
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/admin/events/$eventSlug/admission" params={{ eventSlug }}>
              <ClipboardCheck className="h-4 w-4" /> Admission
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5">{value}</p>
    </div>
  );
}
