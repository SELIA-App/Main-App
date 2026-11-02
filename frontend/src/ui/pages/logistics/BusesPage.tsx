import { useMemo, useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  useDeleteBus,
  useEventBuses,
  useOperationalParticipants,
  useSetBusEscorts,
} from "@/application/accommodation";
import { useEventTeam } from "@/application/team";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import {
  TRANSPORT_ROUTE_LABELS,
  teamMemberName,
  type TeamMember,
} from "@/core/entities";
import type { BusDto } from "@/core/entities/accommodation";
import { formatDateTime } from "@/lib/datetime";
import { BusFormDialog } from "@/ui/components/admin/BusFormDialog";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Badge } from "@/ui/components/ui/badge";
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

/**
 * `Автобуси` (`logistics:admin`): the event's coaches and each coach's escorts,
 * picked from the event's team.
 */
export function BusesPage() {
  const { eventId } = useOperationalEvent();
  const buses = useEventBuses(eventId);
  const view = useOperationalParticipants(eventId);
  const candidates = useEventTeam(eventId);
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
    // Team members first; an escort no longer on the team is named by the coach list.
    const names = new Map<string, string>();
    for (const bus of buses.data ?? []) {
      for (const escort of bus.escorts ?? []) {
        if (escort.name) names.set(escort.subject, escort.name);
      }
    }
    for (const c of candidates.data ?? []) names.set(c.subject, teamMemberName(c));
    return (subject: string) => names.get(subject) ?? subject;
  }, [buses.data, candidates.data]);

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
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Име</TableHead>
                <TableHead>Маршрут</TableHead>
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
                  <TableCell className="text-right tabular-nums">
                    {seatsTaken.get(bus.id) ?? 0}
                    {bus.capacity ? ` / ${bus.capacity}` : ""}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {bus.departurePoint || bus.departsAt ? (
                      <>
                        {bus.departurePoint ? (
                          <span className="block">{bus.departurePoint}</span>
                        ) : null}
                        {bus.departsAt ? (
                          <span className="block">{formatDateTime(bus.departsAt)}</span>
                        ) : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    {bus.escortSubjects.length ? (
                      <button
                        type="button"
                        className="text-left text-sm underline-offset-2 hover:underline"
                        onClick={() => setEscortsOf(bus)}
                      >
                        {bus.escortSubjects.map((subject) => (
                          <span key={subject} className="block">
                            {nameOf(subject)}
                          </span>
                        ))}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-sm">
                        <Badge variant="yellow">Няма</Badge>
                        <button
                          type="button"
                          className="underline underline-offset-2 hover:text-primary"
                          onClick={() => setEscortsOf(bus)}
                        >
                          добави
                        </button>
                      </span>
                    )}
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
          nameOf={nameOf}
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

/**
 * Pick a coach's escorts from the event's team; one already on another coach is
 * shown but locked, and a current escort no longer on the team can stay. Saving
 * escorts without the role „Придружител автобус“ asks first, then gives it.
 */
function EscortsDialog({
  eventId,
  bus,
  buses,
  candidates,
  nameOf,
  onClose,
}: {
  eventId: string;
  bus: BusDto;
  buses: BusDto[];
  candidates: TeamMember[];
  nameOf: (subject: string) => string;
  onClose: () => void;
}) {
  const setEscorts = useSetBusEscorts(eventId);
  const [selected, setSelected] = useState(() => new Set(bus.escortSubjects));
  const [confirmGrant, setConfirmGrant] = useState(false);
  const elsewhere = new Map(
    buses
      .filter((other) => other.id !== bus.id)
      .flatMap((other) =>
        other.escortSubjects.map((subject) => [subject, other.name] as const),
      ),
  );
  const bySubject = new Map(candidates.map((c) => [c.subject, c]));
  const offTeam = bus.escortSubjects.filter((subject) => !bySubject.has(subject));
  const withoutRole = [...selected].filter(
    (subject) => bySubject.get(subject)?.escortRole === false,
  );

  const toggle = (subject: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(subject);
      else next.delete(subject);
      return next;
    });

  const save = (grantRole: boolean) =>
    setEscorts.mutate(
      { busId: bus.id, subjects: [...selected], grantRole },
      {
        onSuccess: () => {
          toast.success("Придружителите са записани");
          onClose();
        },
      },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Придружители — {bus.name}</DialogTitle>
        </DialogHeader>
        {candidates.length === 0 && offTeam.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            В екипа на събитието още няма никого. Членовете се добавят от
            „Събития“ → „Екип“.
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
                        toggle(candidate.subject, checked === true)
                      }
                    />
                    <span>{teamMemberName(candidate)}</span>
                    {otherBus ? (
                      <span className="text-xs text-muted-foreground">
                        (в „{otherBus}“)
                      </span>
                    ) : !candidate.escortRole ? (
                      <span className="text-xs text-muted-foreground">
                        без роля „Придружител автобус“
                      </span>
                    ) : null}
                  </label>
                </li>
              );
            })}
            {offTeam.map((subject) => (
              <li key={subject}>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={selected.has(subject)}
                    onCheckedChange={(checked) => toggle(subject, checked === true)}
                  />
                  <span>{nameOf(subject)}</span>
                  <span className="text-xs text-warning">не е в екипа</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Отказ
          </Button>
          <Button
            disabled={setEscorts.isPending}
            onClick={() =>
              withoutRole.length > 0 ? setConfirmGrant(true) : save(false)
            }
          >
            Запази
          </Button>
        </DialogFooter>
      </DialogContent>
      <ConfirmDialog
        open={confirmGrant}
        onOpenChange={setConfirmGrant}
        title="Даване на роля „Придружител автобус“"
        description={`${withoutRole.map(nameOf).join(", ")} ${
          withoutRole.length === 1 ? "няма" : "нямат"
        } роля „Придружител автобус“. При запазване ${
          withoutRole.length === 1 ? "ще я получи" : "ще я получат"
        }. Ролята влиза в сила, след като човекът излезе от профила си и влезе отново.`}
        confirmLabel="Запази и дай ролята"
        destructive={false}
        loading={setEscorts.isPending}
        onConfirm={() => {
          setConfirmGrant(false);
          save(true);
        }}
      />
    </Dialog>
  );
}
