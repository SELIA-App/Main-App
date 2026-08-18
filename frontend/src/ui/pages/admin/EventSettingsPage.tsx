import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useDeleteEvent } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { EVENT_DATE_HINTS, EVENT_STATUS_STYLES } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { EventFormDialog } from "@/ui/components/admin/EventFormDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventSettingsPage() {
  const { event } = useScopedEvent();
  const types = useEventTypes();
  const remove = useDeleteEvent();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const typeName =
    (types.data ?? []).find((t) => t.id === event?.eventTypeId)?.name ?? "—";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Event settings</CardTitle>
          <Button size="sm" onClick={() => setEditOpen(true)} disabled={!event}>
            Edit
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label="Name" value={event?.name ?? "—"} />
          <Detail label="Slug" value={event?.slug ?? "—"} />
          <Detail label="Type" value={typeName} />
          <Detail
            label="Status"
            value={
              event ? (
                <Badge className={EVENT_STATUS_STYLES[event.status]}>
                  {event.status}
                </Badge>
              ) : (
                "—"
              )
            }
          />
          <Detail
            label="Starts"
            value={formatDateTime(event?.startsAt ?? null)}
            hint={EVENT_DATE_HINTS.startsAt}
          />
          <Detail
            label="Ends"
            value={formatDateTime(event?.endsAt ?? null)}
            hint={EVENT_DATE_HINTS.endsAt}
          />
          <Detail
            label="Registration opens"
            value={formatDateTime(event?.registrationOpensAt ?? null)}
            hint={EVENT_DATE_HINTS.registrationOpensAt}
          />
          <Detail
            label="Registration closes"
            value={formatDateTime(event?.registrationClosesAt ?? null)}
            hint={EVENT_DATE_HINTS.registrationClosesAt}
          />
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-base text-destructive">Danger zone</CardTitle>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => setDeleteOpen(true)} disabled={!event}>
            Delete event
          </Button>
        </CardContent>
      </Card>

      <EventFormDialog open={editOpen} onOpenChange={setEditOpen} event={event} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${event?.name}”?`}
        description="This permanently deletes the event and all its registrations."
        loading={remove.isPending}
        onConfirm={() => {
          if (!event) return;
          remove.mutate(event.id, {
            onSuccess: () => {
              toast.success("Event deleted");
              navigate({ to: "/admin" });
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Delete failed"),
          });
        }}
      />
    </div>
  );
}

function Detail({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-0.5">{value}</div>
      {hint ? (
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
