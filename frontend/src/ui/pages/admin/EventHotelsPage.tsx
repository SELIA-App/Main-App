import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, Edit2, Hotel, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useAddEventHotel,
  useBoard,
  useCopyEventHotels,
  useEventHotels,
  useHotelCatalog,
  useRemoveEventHotel,
  useUpdateEventHotel,
  type EventHotelSummary,
} from "@/application/accommodation";
import { useAdminEvents } from "@/application/events";
import { useMe } from "@/application/me";
import { canManageAccommodation } from "@/ui/components/accommodation/scopes";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Button } from "@/ui/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

type HotelDialogState =
  | { open: false }
  | { open: true; eventHotel: EventHotelSummary | null };

/**
 * Per-event hotel allotments: which catalog hotels this edition uses and how
 * many people each takes. Capacity bounds the placement algorithm only — it
 * never limits registration, and a manual move may still exceed it.
 */
export function EventHotelsPage() {
  const { eventId } = useScopedEvent();
  const me = useMe();
  const mayManage = canManageAccommodation(me.data);

  const eventHotels = useEventHotels(eventId);
  const board = useBoard(mayManage ? eventId : "");
  const removeHotel = useRemoveEventHotel(eventId);

  const [hotelDialog, setHotelDialog] = useState<HotelDialogState>({
    open: false,
  });
  const [copyOpen, setCopyOpen] = useState(false);
  const [toRemove, setToRemove] = useState<EventHotelSummary | null>(null);

  const rows = useMemo(
    () =>
      [...(eventHotels.data ?? [])].sort(
        (a, b) =>
          (a.position ?? 0) - (b.position ?? 0) ||
          a.name.localeCompare(b.name, "bg"),
      ),
    [eventHotels.data],
  );

  // Placed people per hotel — only known once a placement has been applied.
  const placedByEventHotel = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of board.data ?? []) {
      map.set(
        h.eventHotelId,
        h.groups.reduce((n, g) => n + g.members.length, 0),
      );
    }
    return map;
  }, [board.data]);

  const totalCapacity = rows.every((r) => r.capacity != null)
    ? rows.reduce((n, r) => n + (r.capacity ?? 0), 0)
    : null;

  if (!mayManage) {
    return (
      <p className="text-sm text-muted-foreground">
        Управлението на хотелите изисква права за настаняване.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Хотелите за това състезание и капацитетът на всеки. Капацитетът е
          ограничение само за автоматичното разпределение — не спира
          регистрациите. Нови хотели се добавят в{" "}
          <Link to="/admin/hotels" className="underline underline-offset-2">
            справочника с хотели
          </Link>
          .
        </p>
        <Button
          className="shrink-0"
          onClick={() => setHotelDialog({ open: true, eventHotel: null })}
        >
          <Plus className="mr-2 h-4 w-4" />
          Добави хотел
        </Button>
      </div>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[70px]">Ред</TableHead>
              <TableHead className="min-w-[200px]">Хотел</TableHead>
              <TableHead className="w-[140px] text-right">Капацитет</TableHead>
              <TableHead className="w-[140px] text-right">Настанени</TableHead>
              <TableHead className="w-[100px] text-right">Действия</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {eventHotels.isLoading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : eventHotels.isError ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-destructive">
                  Хотелите не можаха да бъдат заредени. Опитайте отново.
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-32 text-center text-muted-foreground"
                >
                  <Hotel className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  <p>
                    Към състезанието няма добавени хотели. Добавете хотел или
                    ги копирайте от друго състезание.
                  </p>
                  {/* Copying sets an event up from scratch only — the API
                      refuses it (409) once the event has any hotel. */}
                  <Button
                    variant="outline"
                    className="mt-3"
                    onClick={() => setCopyOpen(true)}
                  >
                    <Copy className="mr-2 h-4 w-4" />
                    Копирай от друго състезание
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const placed = placedByEventHotel.get(row.id) ?? 0;
                const over = row.capacity != null && placed > row.capacity;
                return (
                  <TableRow key={row.id}>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {row.position ?? "—"}
                    </TableCell>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.capacity ?? (
                        <span className="text-muted-foreground">
                          без ограничение
                        </span>
                      )}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${over ? "font-semibold text-destructive" : ""}`}
                      title={over ? "Над капацитета (ръчно преместване)" : undefined}
                    >
                      {placed}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Редактирай"
                          onClick={() =>
                            setHotelDialog({ open: true, eventHotel: row })
                          }
                        >
                          <Edit2 className="h-4 w-4" />
                          <span className="sr-only">Редактирай</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Премахни от състезанието"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setToRemove(row)}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Премахни</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          {rows.length > 0 ? (
            <TableFooter>
              <TableRow className="font-semibold hover:bg-transparent">
                <TableCell />
                <TableCell>Общо</TableCell>
                <TableCell className="text-right tabular-nums">
                  {totalCapacity ?? (
                    <span className="text-muted-foreground">без ограничение</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {[...placedByEventHotel.values()].reduce((a, b) => a + b, 0)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          ) : null}
        </Table>
      </div>

      {/* Mounted per open, so its form state starts fresh from the row. */}
      {hotelDialog.open ? (
        <EventHotelDialog
          key={hotelDialog.eventHotel?.id ?? "new"}
          editing={hotelDialog.eventHotel}
          onClose={() => setHotelDialog({ open: false })}
          eventId={eventId}
          existing={rows}
        />
      ) : null}

      <CopyHotelsDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        eventId={eventId}
      />

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title="Премахване на хотел"
        description={`Да се премахне ли „${toRemove?.name}“ от това състезание заедно с неговите стаи? Не е възможно, докато в хотела има настанени групи или хора по стаите.`}
        confirmLabel="Премахни"
        cancelLabel="Отказ"
        destructive
        loading={removeHotel.isPending}
        onConfirm={() => {
          if (!toRemove) return;
          removeHotel.mutate(toRemove.id, {
            onSettled: () => setToRemove(null),
          });
        }}
      />
    </div>
  );
}

/** "" in the capacity field means unbounded (`null`). */
function parseCapacity(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  return Number(trimmed);
}

function EventHotelDialog({
  editing,
  onClose,
  eventId,
  existing,
}: {
  editing: EventHotelSummary | null;
  onClose: () => void;
  eventId: string;
  existing: EventHotelSummary[];
}) {
  const catalog = useHotelCatalog();
  const add = useAddEventHotel(eventId);
  const update = useUpdateEventHotel(eventId);

  const [hotelId, setHotelId] = useState("");
  const [capacity, setCapacity] = useState(
    editing?.capacity != null ? String(editing.capacity) : "",
  );
  const [position, setPosition] = useState(() =>
    String(
      editing?.position ??
        (existing.length === 0
          ? 1
          : Math.max(...existing.map((e) => e.position ?? 0)) + 1),
    ),
  );
  const [error, setError] = useState<string | null>(null);

  const usedHotelIds = new Set(existing.map((e) => e.hotelId));
  const available = (catalog.data ?? [])
    .filter((h) => !usedHotelIds.has(h.id))
    .sort((a, b) => a.name.localeCompare(b.name, "bg"));

  const pending = add.isPending || update.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCapacity = parseCapacity(capacity);
    if (parsedCapacity === "invalid") {
      setError("Капацитетът трябва да е цяло неотрицателно число или празно.");
      return;
    }
    if (!/^-?\d+$/.test(position.trim())) {
      setError("Редът трябва да е цяло число.");
      return;
    }
    const parsedPosition = Number(position.trim());

    if (editing) {
      update.mutate(
        {
          eventHotelId: editing.id,
          input: { capacity: parsedCapacity, position: parsedPosition },
        },
        { onSuccess: onClose },
      );
    } else {
      if (!hotelId) {
        setError("Изберете хотел.");
        return;
      }
      add.mutate(
        { hotelId, capacity: parsedCapacity, position: parsedPosition },
        { onSuccess: onClose },
      );
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? `Хотел „${editing.name}“` : "Добавяне на хотел"}
          </DialogTitle>
          <DialogDescription>
            Празен капацитет означава без ограничение.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {!editing ? (
            <div className="space-y-1.5">
              <Label htmlFor="event-hotel-hotel">
                Хотел <span className="text-destructive">*</span>
              </Label>
              <Select value={hotelId} onValueChange={setHotelId}>
                <SelectTrigger id="event-hotel-hotel" className="w-full">
                  <SelectValue placeholder="Изберете от справочника" />
                </SelectTrigger>
                <SelectContent>
                  {available.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {catalog.isSuccess && available.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Всички хотели от справочника вече са добавени.{" "}
                  <Link to="/admin/hotels" className="underline underline-offset-2">
                    Добавете нов хотел
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="event-hotel-capacity">Капацитет</Label>
              <Input
                id="event-hotel-capacity"
                inputMode="numeric"
                placeholder="без ограничение"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-hotel-position">Ред</Label>
              <Input
                id="event-hotel-position"
                inputMode="numeric"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Отказ
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Запазване..." : editing ? "Запази" : "Добави"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CopyHotelsDialog({
  open,
  onOpenChange,
  eventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
}) {
  const events = useAdminEvents(open);
  const copy = useCopyEventHotels(eventId);
  const [sourceId, setSourceId] = useState("");

  useEffect(() => {
    if (open) setSourceId("");
  }, [open]);

  // Newest first: the usual source is last year's edition.
  const sources = useMemo(
    () =>
      (events.data ?? [])
        .filter((e) => e.id !== eventId)
        .sort((a, b) => (b.startsAt ?? "").localeCompare(a.startsAt ?? "")),
    [events.data, eventId],
  );

  const handleCopy = () => {
    if (!sourceId) return;
    copy.mutate(sourceId, {
      onSuccess: ({ hotels, rooms }) => {
        toast.success(
          hotels === 0
            ? "Избраното състезание няма хотели — нищо не е копирано."
            : `Копирани ${hotels} хотела и ${rooms} стаи.`,
        );
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Копиране на хотели</DialogTitle>
          <DialogDescription>
            Копират се хотелите, капацитетът, редът и стаите — без
            настанявания.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5 py-2">
          <Label htmlFor="copy-hotels-source">Състезание</Label>
          <Select value={sourceId} onValueChange={setSourceId}>
            <SelectTrigger id="copy-hotels-source" className="w-full">
              <SelectValue placeholder="Изберете състезание" />
            </SelectTrigger>
            <SelectContent>
              {sources.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={copy.isPending}
          >
            Отказ
          </Button>
          <Button onClick={handleCopy} disabled={!sourceId || copy.isPending}>
            {copy.isPending ? "Копиране..." : "Копирай"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
