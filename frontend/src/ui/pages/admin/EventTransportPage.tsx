import { useState } from "react";
import { Bus, MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { useDeleteBus, useEventBuses } from "@/application/accommodation";
import { useMe } from "@/application/me";
import {
  useDeleteTransportOption,
  useTransportOptions,
} from "@/application/transportOptions";
import {
  ORGANIZED_TRANSPORTATION_TYPES,
  TRANSPORT_ROUTE_LABELS,
  type OrganizedTransportationType,
  type TransportOptionGroupDto,
} from "@/core/entities";
import type { BusDto } from "@/core/entities/accommodation";
import { formatDateTime } from "@/lib/datetime";
import { canManageAccommodation } from "@/ui/components/accommodation/scopes";
import { BusFormDialog } from "@/ui/components/admin/BusFormDialog";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { TransportOptionGroupDialog } from "@/ui/components/admin/TransportOptionGroupDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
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
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

type GroupDialogState =
  | { open: false }
  | { open: true; route: OrganizedTransportationType; group: TransportOptionGroupDto | null };

type BusDialogState =
  | { open: false }
  | { open: true; route: OrganizedTransportationType; bus: BusDto | null };

/**
 * Per-event transport configuration: the questions each organised route asks
 * during registration (stops, arrival windows, directions — whatever this
 * edition needs) and the coaches the ops team seats people on.
 */
export function EventTransportPage() {
  const { eventId } = useScopedEvent();
  const me = useMe();
  const canManageBuses = canManageAccommodation(me.data);

  const groups = useTransportOptions(eventId || undefined);
  const buses = useEventBuses(eventId, canManageBuses);
  const deleteGroup = useDeleteTransportOption(eventId);
  const deleteBus = useDeleteBus(eventId);

  const [groupDialog, setGroupDialog] = useState<GroupDialogState>({ open: false });
  const [busDialog, setBusDialog] = useState<BusDialogState>({ open: false });
  const [groupToDelete, setGroupToDelete] = useState<TransportOptionGroupDto | null>(null);
  const [busToDelete, setBusToDelete] = useState<BusDto | null>(null);

  const groupsFor = (route: OrganizedTransportationType) =>
    (groups.data ?? []).filter((g) => g.transportationType === route);
  const nextSortOrderFor = (route: OrganizedTransportationType) => {
    const orders = groupsFor(route).map((g) => g.sortOrder);
    return orders.length === 0 ? 0 : Math.max(...orders) + 1;
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Участниците, избрали организиран маршрут, отговарят на въпросите по-долу
        при регистрация. Настройте ги според състезанието — часове на пристигане,
        спирки и указания — вместо да използвате фиксирани отговори във формуляра.
      </p>

      {ORGANIZED_TRANSPORTATION_TYPES.map((route) => {
        const routeGroups = groupsFor(route);
        return (
          <Card key={route}>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">
                Въпроси — {TRANSPORT_ROUTE_LABELS[route]}
              </CardTitle>
              <Button
                size="sm"
                disabled={!eventId}
                onClick={() => setGroupDialog({ open: true, route, group: null })}
              >
                <Plus className="mr-1 h-4 w-4" /> Добави въпрос
              </Button>
            </CardHeader>
            <CardContent>
              {groups.isLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : routeGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Все още няма въпроси — участниците по този маршрут ще бъдат попитани
                  само кой маршрут ще използват.
                </p>
              ) : (
                <ul className="divide-y">
                  {routeGroups.map((group) => (
                    <li key={group.id} className="flex items-start gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{group.label}</span>
                          <Badge variant={group.required ? "default" : "secondary"}>
                            {group.required ? "задължителен" : "незадължителен"}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            поредност {group.sortOrder}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {group.choices.map((choice) => (
                            <Badge key={choice} variant="outline">
                              {choice}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <RowMenu
                        onEdit={() => setGroupDialog({ open: true, route, group })}
                        onDelete={() => setGroupToDelete(group)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bus className="h-4 w-4" /> Автобуси
          </CardTitle>
          <Button
            size="sm"
            disabled={!eventId || !canManageBuses}
            onClick={() => setBusDialog({ open: true, route: "organized_sofia", bus: null })}
          >
            <Plus className="mr-1 h-4 w-4" /> Добави автобус
          </Button>
        </CardHeader>
        <CardContent>
          {!canManageBuses ? (
            <p className="text-sm text-muted-foreground">
              За управление на автобусите е необходимо разрешение <code>manage:accommodation</code>.
            </p>
          ) : buses.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : (buses.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Все още няма автобуси. Добавете превозните средства, с които екипът
              ще превозва участниците.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Име</TableHead>
                    <TableHead>Маршрут</TableHead>
                    <TableHead>Превозвач</TableHead>
                    <TableHead className="text-right">Капацитет</TableHead>
                    <TableHead>Отпътуване</TableHead>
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
                      <TableCell className="text-right">{bus.capacity ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {[bus.departurePoint, bus.departsAt ? formatDateTime(bus.departsAt) : null]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </TableCell>
                      <TableCell>
                        <RowMenu
                          onEdit={() =>
                            setBusDialog({
                              open: true,
                              route:
                                bus.transportationType === "personal"
                                  ? "organized_sofia"
                                  : bus.transportationType,
                              bus,
                            })
                          }
                          onDelete={() => setBusToDelete(bus)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {groupDialog.open ? (
        <TransportOptionGroupDialog
          open
          onOpenChange={(open) => !open && setGroupDialog({ open: false })}
          eventId={eventId}
          route={groupDialog.route}
          group={groupDialog.group}
          nextSortOrder={nextSortOrderFor(groupDialog.route)}
        />
      ) : null}
      {busDialog.open ? (
        <BusFormDialog
          open
          onOpenChange={(open) => !open && setBusDialog({ open: false })}
          eventId={eventId}
          route={busDialog.route}
          bus={busDialog.bus}
        />
      ) : null}

      <ConfirmDialog
        open={groupToDelete != null}
        onOpenChange={(open) => !open && setGroupToDelete(null)}
        title={`Изтриване на „${groupToDelete?.label}“?`}
        description="Въпросът ще бъде премахнат от регистрационната форма. Вече подадените отговори ще останат в регистрациите."
        loading={deleteGroup.isPending}
        onConfirm={() => {
          if (!groupToDelete) return;
          deleteGroup.mutate(groupToDelete.id, {
            onSuccess: () => {
              toast.success("Въпросът е изтрит");
              setGroupToDelete(null);
            },
          });
        }}
      />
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

function RowMenu({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Действия">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>Редактирай</DropdownMenuItem>
        <DropdownMenuItem className="text-destructive" onClick={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
