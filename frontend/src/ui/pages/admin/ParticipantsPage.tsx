import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { useAdminEvents, useCategories } from "@/application/events";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  type EventParticipant,
  type RegistrationStatus,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Card, CardContent } from "@/ui/components/ui/card";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { DataTable } from "@/ui/components/ui/data-table";
import { Field } from "@/ui/components/Field";
import { Select } from "@/ui/components/ui/select";

const STATUSES: RegistrationStatus[] = [
  "pending",
  "confirmed",
  "cancelled",
  "waitlisted",
];

export function ParticipantsPage() {
  const events = useAdminEvents();
  const [eventId, setEventId] = useState("");
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);

  const categoryName = useMemo(() => {
    const map = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [categories.data]);

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Update failed");

  const columns = useMemo<ColumnDef<EventParticipant>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (p) =>
          p.participant?.name ??
          p.participant?.username ??
          p.registration.logtoSubject,
        cell: ({ getValue }) => (
          <span className="font-medium">{getValue<string>()}</span>
        ),
      },
      {
        id: "email",
        header: "Email",
        accessorFn: (p) => p.participant?.email ?? "—",
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">{getValue<string>()}</span>
        ),
      },
      {
        id: "role",
        header: "Role",
        accessorFn: (p) =>
          PARTICIPATION_ROLE_LABELS[p.registration.participationRole],
      },
      {
        id: "category",
        header: "Category",
        accessorFn: (p) => categoryName(p.registration.categoryId),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <Select
            className="h-8 w-32"
            value={row.original.registration.status}
            onChange={(e) =>
              update.mutate(
                {
                  id: row.original.registration.id,
                  input: { status: e.target.value as RegistrationStatus },
                },
                { onError },
              )
            }
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        ),
      },
      {
        id: "attended",
        header: "Attended",
        cell: ({ row }) => (
          <Checkbox
            checked={row.original.registration.attended}
            onCheckedChange={(checked) =>
              update.mutate(
                {
                  id: row.original.registration.id,
                  input: { attended: checked === true },
                },
                { onError },
              )
            }
          />
        ),
      },
    ],
    [categoryName, update],
  );

  return (
    <div>
      <PageHeader
        title="Participants"
        description="Review registrations and update status or attendance."
      />

      <Card className="mb-6">
        <CardContent className="pt-6">
          <Field label="Event" htmlFor="participants-event">
            <Select
              id="participants-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
            >
              <option value="">Select an event…</option>
              {(events.data ?? []).map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </Card>

      {eventId ? (
        <DataTable
          columns={columns}
          data={participants.data ?? []}
          loading={participants.isLoading}
          searchPlaceholder="Search participants…"
          emptyMessage="No registrations for this event yet."
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Pick an event to see who registered.
        </p>
      )}
    </div>
  );
}
