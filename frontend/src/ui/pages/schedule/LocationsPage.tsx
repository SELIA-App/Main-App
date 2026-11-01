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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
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

  const [adding, setAdding] = useState(false);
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
        setAdding(false);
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
        actions={
          canEdit ? (
            <Button className={ACTION} onClick={() => setAdding(true)}>
              <Plus /> Ново място
            </Button>
          ) : undefined
        }
      />

      <Dialog
        open={adding}
        onOpenChange={(open) => {
          setAdding(open);
          if (!open) setName("");
        }}
      >
        <DialogContent>
          <form onSubmit={add} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Ново място</DialogTitle>
              <DialogDescription>
                Записите в програмата ще могат да сочат към него.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="location-name">Име</Label>
              <Input
                id="location-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={SCHEDULE_LIMITS.locationName}
                placeholder="например „Зала 1“"
                className="h-11 sm:h-9"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                Отказ
              </Button>
              <Button type="submit" disabled={create.isPending || !name.trim()}>
                <Plus /> Добави
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
