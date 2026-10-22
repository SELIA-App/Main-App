import { useMemo, useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  useDeleteBus,
  useEscortCandidates,
  useEventBuses,
  useOperationalParticipants,
  useSetBusEscorts,
} from "@/application/accommodation";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { TRANSPORT_ROUTE_LABELS } from "@/core/entities";
import type { BusDto, EscortCandidateDto } from "@/core/entities/accommodation";
import { formatDateTime } from "@/lib/datetime";
import { BusFormDialog } from "@/ui/components/admin/BusFormDialog";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { PageTitle } from "@/ui/components/ui/typography";

type BusDialogState = { open: false } | { open: true; bus: BusDto | null };

const candidateName = (candidate: EscortCandidateDto) =>
  candidate.name ?? candidate.username ?? candidate.email ?? candidate.subject;

/**
 * `Автобуси` (`logistics:admin`): the event's coaches and each coach's escorts,
 * picked from the accounts holding `logistics:boarding`.
 */
export function BusesPage() {
  const { eventId } = useOperationalEvent();
  const buses = useEventBuses(eventId);
  const view = useOperationalParticipants(eventId);
  const candidates = useEscortCandidates();
  const deleteBus = useDeleteBus(eventId);
  const [busDialog, setBusDialog] = useState<BusDialogState>({ open: false });
  const [busToDelete, setBusToDelete] = useState<BusDto | null>(null);
  const [escortsOf, setEscortsOf] = useState<BusDto | null>(null);

  const seatsTaken = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of view.data?.participants ?? []) {
      if (row.bus) counts.set(row.bus.id, (counts.get(row.bus.id) ?? 0) + 1);
    }
    return counts;
  }, [view.data]);
  const nameOf = useMemo(() => {
    const names = new Map(
      (candidates.data ?? []).map((c) => [c.subject, candidateName(c)] as const),
    );
    return (subject: string) => names.get(subject) ?? subject;
  }, [candidates.data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Автобуси</PageTitle>
        <Button
          size="sm"
          disabled={!eventId}
          onClick={() => setBusDialog({ open: true, bus: null })}
        >
          <Plus className="mr-1 h-4 w-4" /> Добави автобус
        </Button>
      </div>

      {buses.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : (buses.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Все още няма автобуси. Добавете превозните средства, с които екипът
          ще превозва участниците.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Име</TableHead>
                <TableHead>Маршрут</TableHead>
                <TableHead>Превозвач</TableHead>
                <TableHead className="text-right">Места</TableHead>
                <TableHead>Отпътуване</TableHead>
                <TableHead>Придружители</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(buses.data ?? []).map((bus) => (
                <TableRow key={bus.id}>
                  <TableCell className="font-medium">{bus.name}</TableCell>
                  <TableCell>
                    {bus.transportationType === "personal"
                      ? "—"
                      : TRANSPORT_ROUTE_LABELS[bus.transportationType]}
                  </TableCell>
                  <TableCell>{bus.operator ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {seatsTaken.get(bus.id) ?? 0}
                    {bus.capacity ? ` / ${bus.capacity}` : ""}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {[
                      bus.departurePoint,
                      bus.departsAt ? formatDateTime(bus.departsAt) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="text-left text-sm underline-offset-2 hover:underline"
                      onClick={() => setEscortsOf(bus)}
                    >
                      {bus.escortSubjects.length
                        ? bus.escortSubjects.map(nameOf).join(", ")
                        : "Няма — добави"}
                    </button>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Действия">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => setBusDialog({ open: true, bus })}
                        >
                          Редактирай
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setEscortsOf(bus)}>
                          Придружители
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setBusToDelete(bus)}
                        >
                          Изтрий
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {busDialog.open ? (
        <BusFormDialog
          open
          onOpenChange={(open) => !open && setBusDialog({ open: false })}
          eventId={eventId}
          route={
            busDialog.bus && busDialog.bus.transportationType !== "personal"
              ? busDialog.bus.transportationType
              : "organized_sofia"
          }
          bus={busDialog.bus}
        />
      ) : null}
      {escortsOf ? (
        <EscortsDialog
          eventId={eventId}
          bus={escortsOf}
          buses={buses.data ?? []}
          candidates={candidates.data ?? []}
          onClose={() => setEscortsOf(null)}
        />
      ) : null}
      <ConfirmDialog
        open={busToDelete != null}
        onOpenChange={(open) => !open && setBusToDelete(null)}
        title={`Изтриване на автобус „${busToDelete?.name}“?`}
        description="Автобусът не може да бъде изтрит, докато има разпределени към него пътници."
        loading={deleteBus.isPending}
        onConfirm={() => {
          if (!busToDelete) return;
          deleteBus.mutate(busToDelete.id, {
            onSuccess: () => {
              toast.success("Автобусът е изтрит");
              setBusToDelete(null);
            },
          });
        }}
      />
    </div>
  );
}

/** Pick a coach's escorts; one already on another coach is shown but locked. */
function EscortsDialog({
  eventId,
  bus,
  buses,
  candidates,
  onClose,
}: {
  eventId: string;
  bus: BusDto;
  buses: BusDto[];
  candidates: EscortCandidateDto[];
  onClose: () => void;
}) {
  const setEscorts = useSetBusEscorts(eventId);
  const [selected, setSelected] = useState(() => new Set(bus.escortSubjects));
  const elsewhere = new Map(
    buses
      .filter((other) => other.id !== bus.id)
      .flatMap((other) =>
        other.escortSubjects.map((subject) => [subject, other.name] as const),
      ),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Придружители — {bus.name}</DialogTitle>
        </DialogHeader>
        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Няма акаунти с роля „Придружител автобус“.
          </p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {candidates.map((candidate) => {
              const otherBus = elsewhere.get(candidate.subject);
              return (
                <li key={candidate.subject}>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={selected.has(candidate.subject)}
                      disabled={otherBus !== undefined}
                      onCheckedChange={(checked) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (checked) next.add(candidate.subject);
                          else next.delete(candidate.subject);
                          return next;
                        })
                      }
                    />
                    <span>{candidateName(candidate)}</span>
                    {otherBus ? (
                      <span className="text-xs text-muted-foreground">
                        (в „{otherBus}“)
                      </span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Отказ
          </Button>
          <Button
            disabled={setEscorts.isPending}
            onClick={() =>
              setEscorts.mutate(
                { busId: bus.id, subjects: [...selected] },
                {
                  onSuccess: () => {
                    toast.success("Придружителите са записани");
                    onClose();
                  },
                },
              )
            }
          >
            Запази
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
