import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useDeleteEvent } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { canDeleteEvents, isOrganizer, useMe } from "@/application/me";
import { EVENT_DATE_HINTS, EVENT_STATUS_LABELS, EVENT_STATUS_STYLES } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { DeleteEventDialog } from "@/ui/components/admin/DeleteEventDialog";
import { EditEventDialog } from "@/ui/components/admin/EditEventDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventSettingsPage() {
  const { event } = useScopedEvent();
  const types = useEventTypes();
  const me = useMe();
  const remove = useDeleteEvent();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const typeName =
    (types.data ?? []).find((t) => t.id === event?.eventTypeId)?.name ?? "—";
  const canDelete = canDeleteEvents(me.data);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="grid-rows-1 items-center">
          <CardTitle className="text-xl font-bold">{event?.name ?? "—"}</CardTitle>
          <CardAction className="row-span-1 self-center">
            {isOrganizer(me.data) ? (
              <Button size="sm" onClick={() => setEditOpen(true)} disabled={!event}>
                Редактирай
              </Button>
            ) : null}
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="grid gap-3 sm:grid-cols-3">
          <Detail label="Кратко име" value={event?.shortName ?? "—"} />
          <Detail label="Тип" value={typeName} />
          <Detail
            label="Статус"
            value={
              event ? (
                <Badge className={EVENT_STATUS_STYLES[event.status]}>
                  {EVENT_STATUS_LABELS[event.status]}
                </Badge>
              ) : (
                "—"
              )
            }
          />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Detail label="Кратък адрес (URL)" value={event?.slug ?? "—"} />
            <Detail label="ID" value={event ? event.id : "—"} />
          </div>
          <Detail
            label="Начало"
            value={formatDateTime(event?.startsAt ?? null)}
            hint={EVENT_DATE_HINTS.startsAt}
          />
          <Detail
            label="Край"
            value={formatDateTime(event?.endsAt ?? null)}
            hint={EVENT_DATE_HINTS.endsAt}
          />
          <Detail
            label="Начало на регистрацията"
            value={formatDateTime(event?.registrationOpensAt ?? null)}
            hint={EVENT_DATE_HINTS.registrationOpensAt}
          />
          <Detail
            label="Край на регистрацията"
            value={formatDateTime(event?.registrationClosesAt ?? null)}
            hint={EVENT_DATE_HINTS.registrationClosesAt}
          />
        </CardContent>
      </Card>

      {canDelete ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">
              Опасна зона
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => setDeleteOpen(true)}
              disabled={!event}
            >
              Изтрий събитието
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <EditEventDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        event={event ?? null}
        onSaved={(saved) => {
          // The URL carries the slug: follow a changed one, or the page loses its event.
          if (event && saved.slug !== event.slug) {
            void navigate({
              to: "/events/$eventSlug/settings",
              params: { eventSlug: saved.slug },
              replace: true,
            });
          }
        }}
      />
      <DeleteEventDialog
        event={event}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        loading={remove.isPending}
        onConfirm={(input) => {
          if (!event) return;
          remove.mutate(
            { id: event.id, input },
            {
              onSuccess: () => {
                toast.success(`Събитието „${event.name}“ беше изтрито`);
                navigate({ to: "/events" });
              },
              onError: (e) =>
                toast.error(
                  e instanceof Error ? e.message : "Изтриването е неуспешно",
                ),
            },
          );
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
      <p className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="mt-0.5">{value}</div>
      {hint ? (
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
