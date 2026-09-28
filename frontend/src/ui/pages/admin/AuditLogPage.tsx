import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useAuditLog } from "@/application/audit";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import type { AuditEntryDto } from "@/core/entities";
import { formatSofiaDateTime } from "@/lib/datetime";
import {
  canManageRegistrations,
  canReadAudit,
} from "@/ui/components/accommodation/scopes";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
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

/**
 * Human labels for the writes staff actually perform, keyed by
 * `METHOD route-pattern` exactly as the audit middleware records them
 * (patterns relative to the `/api` mount). Anything not listed falls back to
 * the raw `METHOD route` — never hidden.
 */
const ACTION_LABELS: Record<string, string> = {
  // Accommodation ops (row screens)
  "POST /events/:eventId/participants/:registrationId/arrival": "Статус на пристигане",
  "POST /events/:eventId/participants/:registrationId/badge": "Издаден бадж",
  "POST /events/:eventId/participants/:registrationId/boarding": "Качване в автобус",
  "PATCH /events/:eventId/participants/:registrationId/attendance-intent": "Ще дойде?",
  "PATCH /events/:eventId/participants/:registrationId/call-status": "Статус на обаждане",
  "PATCH /events/:eventId/participants/:registrationId/note": "Бележка",
  "PATCH /events/:eventId/participants/:registrationId/payment": "Плащане",
  "PATCH /events/:eventId/participants/:registrationId/bus": "Автобус на участник",
  "PATCH /events/:eventId/participants/:registrationId/travel-group": "Група на участник",
  // Rooms
  "POST /events/:eventId/hotels/:eventHotelId/rooms": "Нова стая",
  "PATCH /rooms/:roomId": "Промяна на стая",
  "DELETE /rooms/:roomId": "Изтрита стая",
  "PUT /rooms/:roomId/occupants": "Настаняване в стая",
  // Accommodation admin
  "POST /events/:eventId/hotels": "Добавен хотел към събитието",
  "PATCH /events/:eventId/hotels/:eventHotelId": "Промяна на хотел за събитието",
  "DELETE /events/:eventId/hotels/:eventHotelId": "Премахнат хотел от събитието",
  "POST /events/:eventId/buses": "Нов автобус",
  "PATCH /events/:eventId/buses/:busId": "Промяна на автобус",
  "DELETE /events/:eventId/buses/:busId": "Изтрит автобус",
  "POST /events/:eventId/accommodation/placement-runs": "Ново разпределение",
  "POST /events/:eventId/accommodation/placement-runs/:runId/commit": "Потвърдено разпределение",
  "POST /events/:eventId/accommodation/placement-runs/:runId/discard": "Отхвърлено разпределение",
  "PATCH /events/:eventId/accommodation/placements/:travelGroupId": "Преместена група",
  // Registrations
  "POST /events/:eventId/registrations": "Нова регистрация",
  "PATCH /events/:eventId/registrations/me": "Участникът промени регистрацията си",
  "DELETE /events/:eventId/registrations/me": "Участникът отказа регистрацията си",
  "PATCH /registrations/:id": "Редакция на регистрация",
};

function actionLabel(entry: AuditEntryDto): string {
  return (
    ACTION_LABELS[`${entry.method} ${entry.route}`] ??
    `${entry.method} ${entry.route}`
  );
}

/**
 * `Дневник на действията` — the event's audit trail (`GET /audit-log`,
 * scope `read:audit`), newest first, paged with Зареди още.
 *
 * Participant names are resolved from `useEventParticipants` (the admin
 * participants list, `manage:registrations`) — the same cached query the
 * Participants tab uses. Without that scope the column falls back to the
 * registration id rather than firing a request that would 403.
 */
export function AuditLogPage() {
  const { eventId } = useScopedEvent();
  const me = useMe();
  const mayRead = canReadAudit(me.data);
  const mayResolveNames = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayResolveNames);
  const [registrationId, setRegistrationId] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const log = useAuditLog(
    { eventId, registrationId: registrationId || undefined },
    mayRead && Boolean(eventId),
  );

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of participants.data ?? []) {
      map.set(
        p.registration.id,
        p.participant?.name ?? p.registration.code,
      );
    }
    return map;
  }, [participants.data]);

  const participantOptions = useMemo(
    () => [...nameById].sort((a, b) => a[1].localeCompare(b[1], "bg")),
    [nameById],
  );

  const entries = useMemo(
    () => log.data?.pages.flatMap((page) => page.entries) ?? [],
    [log.data],
  );

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (me.isLoading) return <Skeleton className="h-96 w-full" />;

  if (!mayRead) {
    return (
      <p className="text-sm text-muted-foreground">
        Нямате достъп до дневника на действията (изисква се `read:audit`).
      </p>
    );
  }

  return (
    <div>
      <PageHeader
        title="Дневник на действията"
        description="Всяка промяна, направена от екипа или от участниците, най-новите първи."
        actions={
          mayResolveNames ? (
            <select
              className="rounded-md border border-input bg-background px-2 py-2 text-sm"
              value={registrationId}
              onChange={(e) => {
                setRegistrationId(e.target.value);
                setExpanded(new Set());
              }}
            >
              <option value="">Всички участници</option>
              {participantOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      {log.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : log.isError ? (
        <p className="text-sm text-destructive">
          Дневникът не можа да бъде зареден.
        </p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Няма записи.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Дата и час</TableHead>
                  <TableHead>Извършил</TableHead>
                  <TableHead>Действие</TableHead>
                  <TableHead>Участник</TableHead>
                  <TableHead>Резултат</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const isOpen = expanded.has(entry.id);
                  return (
                    <Fragment key={entry.id}>
                      <TableRow>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Детайли"
                            aria-expanded={isOpen}
                            onClick={() => toggle(entry.id)}
                          >
                            {isOpen ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                            <span className="sr-only">Детайли</span>
                          </Button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          {formatSofiaDateTime(entry.createdAt)}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-2">
                            {entry.actorName ?? entry.actorSubject}
                            {entry.actorKind === "service" ? (
                              <Badge variant="neutral">услуга</Badge>
                            ) : null}
                          </span>
                        </TableCell>
                        <TableCell>{actionLabel(entry)}</TableCell>
                        <TableCell>
                          {entry.registrationId
                            ? nameById.get(entry.registrationId) ?? (
                                <span className="font-mono text-xs text-muted-foreground">
                                  {entry.registrationId}
                                </span>
                              )
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={entry.status < 400 ? "success" : "destructive"}
                          >
                            {entry.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                      {isOpen ? (
                        <TableRow>
                          <TableCell />
                          <TableCell colSpan={5}>
                            <div className="space-y-1 text-xs">
                              <div className="font-mono text-muted-foreground">
                                {entry.method} {entry.route}
                              </div>
                              <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 font-mono whitespace-pre-wrap break-words">
                                {entry.body === null
                                  ? "(няма записано тяло на заявката)"
                                  : JSON.stringify(entry.body, null, 2)}
                              </pre>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {log.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                disabled={log.isFetchingNextPage}
                onClick={() => log.fetchNextPage()}
              >
                {log.isFetchingNextPage ? "Зареждане…" : "Зареди още"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
