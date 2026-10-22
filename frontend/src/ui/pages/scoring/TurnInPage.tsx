import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { useMe, canManageTurnIn } from "@/application/me";
import { useSetTurnedIn, useTurnInParticipants } from "@/application/turnIns";
import type { TurnInParticipantDto } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { DataTable, SortableHeader } from "@/ui/components/ui/data-table";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function TurnInPage() {
  const me = useMe();
  const allowed = canManageTurnIn(me.data);
  const { eventId, isLoading: eventLoading } = useScopedEvent();
  const participants = useTurnInParticipants(eventId || undefined, allowed);
  const update = useSetTurnedIn(eventId);

  const columns = useMemo<ColumnDef<TurnInParticipantDto>[]>(
    () => [
      {
        accessorKey: "code",
        header: ({ column }) => (
          <SortableHeader
            label="Код"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono font-medium">{row.original.code}</span>
        ),
      },
      {
        accessorKey: "fullName",
        header: ({ column }) => (
          <SortableHeader
            label="Име"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          />
        ),
        cell: ({ row }) => (
          <span className="font-medium">{row.original.fullName}</span>
        ),
      },
      {
        id: "turnedIn",
        header: "Предадена работа",
        cell: ({ row }) => {
          const checked = row.original.turnedInAt !== null;
          return (
            <div className="flex items-center gap-2">
              <Checkbox
                checked={checked}
                disabled={update.isPending}
                aria-label={`${checked ? "Отбележи като непредадена" : "Отбележи като предадена"}: ${row.original.fullName}`}
                onCheckedChange={(value) => {
                  if (value === "indeterminate") return;
                  update.mutate(
                    {
                      registrationId: row.original.registrationId,
                      turnedIn: value,
                    },
                    {
                      onSuccess: () =>
                        toast.success(
                          value
                            ? "Работата е отбелязана като предадена"
                            : "Отбелязването е премахнато",
                        ),
                      onError: (error) =>
                        toast.error(
                          error instanceof Error
                            ? error.message
                            : "Промяната не бе запазена",
                        ),
                    },
                  );
                }}
              />
              <span className="text-sm text-muted-foreground">
                {checked ? "Предадена" : "Не е предадена"}
              </span>
            </div>
          );
        },
      },
    ],
    [update],
  );

  if (!me.isLoading && !allowed) {
    return (
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Нямате достъп</CardTitle>
          <CardDescription>
            Управлението на предадените работи изисква право scoring:turn-in, scoring:coordinator или scoring:admin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Оценяване"
        title="Предадени работи"
        description="Отбележете кои участници са предали работата си. Само предадени работи се допускат до оценяване."
      />
      <DataTable
        columns={columns}
        data={participants.data ?? []}
        loading={me.isLoading || eventLoading || participants.isLoading}
        searchPlaceholder="Търсене по код или име…"
        emptyMessage="Няма активни участници за това събитие."
      />
    </div>
  );
}
