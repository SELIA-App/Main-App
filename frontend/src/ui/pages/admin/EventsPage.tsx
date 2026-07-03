import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { useAdminEvents, useDeleteEvent } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import type { EventDto, EventStatus } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { EventFormDialog } from "@/ui/components/admin/EventFormDialog";
import { EventCategoriesDialog } from "@/ui/components/admin/EventCategoriesDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { DataTable, SortableHeader } from "@/ui/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { toast } from "sonner";

const STATUS_STYLES: Record<EventStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-brand-green",
  closed: "bg-destructive",
};

function StatusBadge({ status }: { status: EventStatus }) {
  return <Badge className={STATUS_STYLES[status]}>{status}</Badge>;
}

export function EventsPage() {
  const events = useAdminEvents();
  const types = useEventTypes();
  const remove = useDeleteEvent();

  const [createOpen, setCreateOpen] = useState(false);
  const [editEvent, setEditEvent] = useState<EventDto | null>(null);
  const [deleteEvent, setDeleteEvent] = useState<EventDto | null>(null);
  const [viewEvent, setViewEvent] = useState<EventDto | null>(null);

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
          <span className="font-medium">{row.original.name}</span>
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
                <DropdownMenuItem onClick={() => setEditEvent(row.original)}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setViewEvent(row.original)}>
                  View categories
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setDeleteEvent(row.original)}
                >
                  Delete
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
        title="Events"
        description="Create and manage competition editions."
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

      <EventFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EventFormDialog
        open={editEvent !== null}
        onOpenChange={(o) => !o && setEditEvent(null)}
        event={editEvent}
      />
      {viewEvent ? (
        <EventCategoriesDialog
          open={viewEvent !== null}
          onOpenChange={(o) => !o && setViewEvent(null)}
          event={viewEvent}
        />
      ) : null}
      <ConfirmDialog
        open={deleteEvent !== null}
        onOpenChange={(o) => !o && setDeleteEvent(null)}
        title={`Delete “${deleteEvent?.name}”?`}
        description="This permanently deletes the event and all its registrations."
        loading={remove.isPending}
        onConfirm={() => {
          if (!deleteEvent) return;
          remove.mutate(deleteEvent.id, {
            onSuccess: () => {
              toast.success("Event deleted");
              setDeleteEvent(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Delete failed"),
          });
        }}
      />
    </div>
  );
}
