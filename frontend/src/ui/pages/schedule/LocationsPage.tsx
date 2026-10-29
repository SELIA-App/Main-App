import { useState } from "react";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateLocation,
  useDeleteLocation,
  useRenameLocation,
  useScheduleLocations,
} from "@/application/schedule";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useSchedule } from "@/application/schedule";
import { SCHEDULE_LIMITS, type ScheduleLocationUsage } from "@/core/entities";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";

const ACTION = "h-11 sm:h-9";

/** The Schedule's Locations: add, rename, delete (refused while in use). */
export function LocationsPage() {
  const { eventId, isLoading: eventLoading } = useOperationalEvent();
  const schedule = useSchedule(eventId || undefined);
  const locations = useScheduleLocations(eventId || undefined);
  const create = useCreateLocation(eventId);
  const rename = useRenameLocation(eventId);
  const remove = useDeleteLocation(eventId);

  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [toDelete, setToDelete] = useState<ScheduleLocationUsage | null>(null);

  const canEdit = schedule.data?.canEdit ?? false;

  if (eventLoading || locations.isLoading) {
    return <Skeleton className="h-48 w-full" />;
  }
  if (!eventId || locations.isError || !locations.data) {
    return <EmptyState title="Местата не могат да се заредят" />;
  }

  function add(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate(trimmed, {
      onSuccess: () => {
        setName("");
        toast.success("Мястото е добавено");
      },
    });
  }

  function saveRename(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !editing.name.trim()) return;
    rename.mutate(
      { locationId: editing.id, name: editing.name.trim() },
      {
        onSuccess: () => {
          setEditing(null);
          toast.success("Мястото е преименувано");
        },
      },
    );
  }

  return (
    <>
      <PageHeader
        title="Места"
        description="Записите в програмата сочат към място от този списък."
      />

      {canEdit ? (
        <form onSubmit={add} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={SCHEDULE_LIMITS.locationName}
            placeholder="Ново място, например „Зала 1“"
            aria-label="Име на новото място"
            className="h-11 sm:h-9"
          />
          <Button
            type="submit"
            className={ACTION}
            disabled={create.isPending || !name.trim()}
          >
            <Plus /> Добави
          </Button>
        </form>
      ) : null}

      {locations.data.length === 0 ? (
        <EmptyState icon={MapPin} title="Още няма места" />
      ) : (
        <ul className="space-y-2">
          {locations.data.map((location) => (
            <li
              key={location.id}
              className="flex flex-col gap-2 rounded-xl border bg-card p-3 sm:flex-row sm:items-center"
            >
              {editing?.id === location.id ? (
                <form onSubmit={saveRename} className="flex flex-1 flex-col gap-2 sm:flex-row">
                  <Input
                    autoFocus
                    value={editing.name}
                    maxLength={SCHEDULE_LIMITS.locationName}
                    onChange={(e) => setEditing({ id: location.id, name: e.target.value })}
                    aria-label="Ново име"
                    className="h-11 sm:h-9"
                  />
                  <Button type="submit" className={ACTION} disabled={rename.isPending}>
                    Запази
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className={ACTION}
                    onClick={() => setEditing(null)}
                  >
                    Отказ
                  </Button>
                </form>
              ) : (
                <>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="break-words font-medium">{location.name}</span>
                    <Badge variant="neutral">
                      {location.usage === 0
                        ? "не се използва"
                        : `${location.usage} ${location.usage === 1 ? "запис" : "записа"}`}
                    </Badge>
                  </div>
                  {canEdit ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        className={ACTION}
                        onClick={() => setEditing({ id: location.id, name: location.name })}
                      >
                        <Pencil /> Преименувай
                      </Button>
                      <Button
                        variant="outline"
                        className={ACTION}
                        disabled={location.usage > 0}
                        title={
                          location.usage > 0
                            ? "Мястото се използва от записи и не може да се изтрие"
                            : undefined
                        }
                        onClick={() => setToDelete(location)}
                      >
                        <Trash2 /> Изтрий
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Да се изтрие ли мястото?"
        description={toDelete ? `„${toDelete.name}“ ще бъде изтрито.` : undefined}
        confirmLabel="Изтрий"
        loading={remove.isPending}
        onConfirm={() => {
          if (!toDelete) return;
          remove.mutate(toDelete.id, { onSettled: () => setToDelete(null) });
        }}
      />
    </>
  );
}
