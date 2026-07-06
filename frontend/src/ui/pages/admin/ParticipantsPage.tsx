import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
  REGISTRATION_STATUSES,
  type EventParticipant,
  type RegistrationStatus,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { DataTable, SortableHeader } from "@/ui/components/ui/data-table";
import { Select } from "@/ui/components/ui/select";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function ParticipantsPage() {
  const { eventId } = useScopedEvent();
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
        id: "code",
        accessorFn: (p) => p.registration.code,
        header: ({ column }) => (
          <SortableHeader
            label="ID"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
        cell: ({ getValue }) => (
          <span className="font-mono tabular-nums">{getValue<string>()}</span>
        ),
      },
      {
        id: "name",
        accessorFn: (p) =>
          p.participant?.name ??
          p.participant?.username ??
          p.registration.logtoSubject,
        header: ({ column }) => (
          <SortableHeader
            label="Name"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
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
        id: "phone",
        header: "Phone",
        accessorFn: (p) => p.participant?.phone ?? "—",
        cell: ({ getValue }) => (
          <span className="text-muted-foreground tabular-nums">
            {getValue<string>()}
          </span>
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
            {REGISTRATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {REGISTRATION_STATUS_LABELS[s]}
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

      <DataTable
        columns={columns}
        data={participants.data ?? []}
        loading={participants.isLoading}
        searchPlaceholder="Search by name, ID, phone…"
        emptyMessage="No registrations for this event yet."
      />
    </div>
  );
}
