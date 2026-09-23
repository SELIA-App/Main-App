import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useAdminEvents } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import {
  EVENT_STATUS_STYLES,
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
  return <Badge className={EVENT_STATUS_STYLES[status]}>{status}</Badge>;
}

export function EventsPage() {
  const events = useAdminEvents();
  const types = useEventTypes();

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
            label="Name"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
        cell: ({ row }) => (
          <Link
            to="/admin/events/$eventSlug"
            params={{ eventSlug: row.original.slug }}
            className="font-medium text-primary hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        id: "type",
        header: "Type",
        accessorFn: (e) => typeName(e.eventTypeId),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "runs",
        header: "Runs",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDateTime(row.original.startsAt)}
            <br />→ {formatDateTime(row.original.endsAt)}
          </span>
        ),
      },
      {
        id: "registration",
        header: "Registration",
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
                    to="/admin/events/$eventSlug"
                    params={{ eventSlug: row.original.slug }}
                  >
                    Open
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEditEvent(row.original)}>
                  Edit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [typeName],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Events"
        description="Select an event to manage its participants, admission, categories and scoring — or create a new one."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New event
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={events.data ?? []}
        loading={events.isLoading}
        searchPlaceholder="Search events…"
        emptyMessage="No events yet. Create your first one."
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
