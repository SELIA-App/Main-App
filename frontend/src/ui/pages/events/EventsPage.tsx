import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useAdminEvents } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { isOrganizer, useMe } from "@/application/me";
import {
  EVENT_STATUS_STYLES,
  EVENT_STATUS_LABELS,
  type EventDto,
  type EventStatus,
} from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { CreateEventDialog } from "@/ui/components/admin/CreateEventDialog";
import { EditEventDialog } from "@/ui/components/admin/EditEventDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { DataTable, SortableHeader } from "@/ui/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";

function StatusBadge({ status }: { status: EventStatus }) {
  return (
    <Badge className={EVENT_STATUS_STYLES[status]}>
      {EVENT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function EventsPage() {
  const events = useAdminEvents();
  const types = useEventTypes();
  const canConfigure = isOrganizer(useMe().data);

  const [createOpen, setCreateOpen] = useState(false);
  const [editEvent, setEditEvent] = useState<EventDto | null>(null);

  const typeName = useMemo(() => {
    const map = new Map((types.data ?? []).map((t) => [t.id, t.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [types.data]);

  const columns = useMemo<ColumnDef<EventDto>[]>(
    () => [
      {
        accessorKey: "name",
        header: ({ column }) => (
          <SortableHeader
            label="Име"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
        cell: ({ row }) => (
          <Link
            to="/events/$eventSlug"
            params={{ eventSlug: row.original.slug }}
            // Table cells don't wrap by default; long names wrap here instead
            // of widening the table into a horizontal scroll.
            className="block min-w-48 max-w-md font-medium whitespace-normal break-words text-primary hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        id: "type",
        header: "Тип",
        accessorFn: (e) => typeName(e.eventTypeId),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Статус",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "runs",
        header: "Провеждане",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDateTime(row.original.startsAt)}
            <br />→ {formatDateTime(row.original.endsAt)}
          </span>
        ),
      },
      {
        id: "registration",
        header: "Регистрация",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDateTime(row.original.registrationOpensAt)}
            <br />→ {formatDateTime(row.original.registrationClosesAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="text-right">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link
                    to="/events/$eventSlug"
                    params={{ eventSlug: row.original.slug }}
                  >
                    Отвори
                  </Link>
                </DropdownMenuItem>
                {canConfigure ? (
                  <DropdownMenuItem onClick={() => setEditEvent(row.original)}>
                    Редактирай
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [typeName, canConfigure],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Платформа"
        title="Събития"
        description="Изберете събитие, за да управлявате участниците, регистратурата, категориите и оценяването, или създайте ново."
        actions={
          canConfigure ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Ново събитие
            </Button>
          ) : undefined
        }
      />

      <DataTable
        columns={columns}
        data={events.data ?? []}
        loading={events.isLoading}
        searchPlaceholder="Търсене на събития…"
        emptyMessage="Все още няма събития. Създайте първото."
      />

      <CreateEventDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditEventDialog
        open={editEvent !== null}
        onOpenChange={(o) => !o && setEditEvent(null)}
        event={editEvent}
      />
    </div>
  );
}
