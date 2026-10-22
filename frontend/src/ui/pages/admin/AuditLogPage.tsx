import { Fragment, type ReactNode, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Search, X } from "lucide-react";
import { useAuditActors, useAuditLog } from "@/application/audit";
import { useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import type { AuditEntryDto } from "@/core/entities";
import { formatSofiaDateTime, sofiaDayStart } from "@/lib/datetime";
import {
  canManageRegistrations,
  canReadAudit,
} from "@/ui/components/accommodation/scopes";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import {
  ACTION_FILTER_OPTIONS,
  actionLabel,
} from "@/ui/components/audit/auditLabels";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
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

const SELECT_CLASS =
  "h-9 w-full min-w-0 truncate rounded-md border border-input bg-background px-2.5 text-sm shadow-xs transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Maximum number of sequential pages to auto-fetch per search query burst */
const MAX_AUTO_FETCH_PAGES = 10;
/** Minimum matching rows to reach before pausing auto-fetch */
const TARGET_MATCHES_PER_QUERY = 25;

/**
 * How a registration is shown in the Участник column: its code, then the name
 * (falling back to the participant's Logto id when there's none).
 */
interface ParticipantLabel {
  code: string;
  name: string;
}

/** Checks if an audit entry matches the search term across any of its columns or payload */
function matchesAuditSearch(
  entry: AuditEntryDto,
  term: string,
  participant: ParticipantLabel | undefined,
): boolean {
  if (!term) return true;

  // 1. Date & time (formatted as Sofia time)
  const dateStr = formatSofiaDateTime(entry.createdAt).toLowerCase();
  if (dateStr.includes(term)) return true;

  // 2. Actor (name, subject, or service)
  const actor = (entry.actorName ?? entry.actorSubject ?? "").toLowerCase();
  if (actor.includes(term)) return true;
  if (entry.actorKind && entry.actorKind.toLowerCase().includes(term)) return true;
  if (entry.actorKind === "service" && "услуга".includes(term)) return true;

  // 3. Action label, method, and route
  const label = actionLabel(entry).toLowerCase();
  if (label.includes(term)) return true;
  if (entry.method.toLowerCase().includes(term)) return true;
  if (entry.route.toLowerCase().includes(term)) return true;

  // 4. Participant (code, name or registrationId)
  if (participant?.code.toLowerCase().includes(term)) return true;
  if (participant?.name.toLowerCase().includes(term)) return true;
  if (entry.registrationId && entry.registrationId.toLowerCase().includes(term)) return true;

  // 5. Result status code
  if (String(entry.status).includes(term)) return true;

  // 6. Request payload / body
  if (entry.body !== null && entry.body !== undefined) {
    try {
      const bodyStr = JSON.stringify(entry.body).toLowerCase();
      if (bodyStr.includes(term)) return true;
    } catch {
      // Ignore circular or unstringifiable bodies
    }
  }

  return false;
}

/**
 * `Дневник на действията` — the event's audit trail (`GET /audit-log`,
 * `system:admin`, or `events:admin` for one event), newest first, paged with Зареди още. The participant,
 * actor, action and period filters run on the server (so they cover the whole
 * trail); the free-text search is client-side over the loaded pages, with
 * automatic background fetching of older ones.
 *
 * Participant names are resolved from `useEventParticipants` (the admin
 * participants list, `events:admin`) — the same cached query the
 * Participants tab uses. Without that scope the column falls back to the
 * registration id rather than firing a request that would 403.
 */
export function AuditLogPage() {
  const { eventId } = useScopedEvent();
  const me = useMe();
  const mayRead = canReadAudit(me.data);
  const mayResolveNames = canManageRegistrations(me.data);
  const participants = useEventParticipants(eventId, mayResolveNames);
  const actors = useAuditActors(eventId, mayRead && Boolean(eventId));
  const [registrationId, setRegistrationId] = useState("");
  const [actorSubject, setActorSubject] = useState("");
  /** An `ACTION_FILTER_OPTIONS` label; "" = every action. */
  const [actionFilter, setActionFilter] = useState("");
  /** `yyyy-MM-dd` Sofia calendar days, both inclusive; "" = open-ended. */
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  // Search input state and debounced query
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [autoFetchCount, setAutoFetchCount] = useState(0);

  const log = useAuditLog(
    {
      eventId,
      registrationId: registrationId || undefined,
      actorSubject: actorSubject || undefined,
      actions: ACTION_FILTER_OPTIONS.find((o) => o.label === actionFilter)
        ?.actions,
      from: fromDay ? sofiaDayStart(fromDay) : undefined,
      to: toDay ? sofiaDayStart(toDay, 1) : undefined,
    },
    mayRead && Boolean(eventId),
  );
  const hasFilters = Boolean(
    registrationId || actorSubject || actionFilter || fromDay || toDay,
  );

  /** Applies a server-side filter change and collapses any open details. */
  const setFilter =
    (set: (value: string) => void) => (value: string) => {
      set(value);
      setExpanded(new Set());
    };
  const clearFilters = () => {
    setRegistrationId("");
    setActorSubject("");
    setActionFilter("");
    setFromDay("");
    setToDay("");
    setExpanded(new Set());
  };

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim().toLowerCase());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset auto-fetch counter when the search query or a filter changes
  useEffect(() => {
    setAutoFetchCount(0);
  }, [debouncedQuery, registrationId, actorSubject, actionFilter, fromDay, toDay]);

  const participantById = useMemo(() => {
    const map = new Map<string, ParticipantLabel>();
    for (const p of participants.data ?? []) {
      map.set(p.registration.id, {
        code: p.registration.code,
        name: p.participant?.name ?? p.registration.logtoSubject,
      });
    }
    return map;
  }, [participants.data]);

  const participantOptions = useMemo(
    () =>
      [...participantById].sort((a, b) =>
        a[1].name.localeCompare(b[1].name, "bg"),
      ),
    [participantById],
  );

  const entries = useMemo(
    () => log.data?.pages.flatMap((page) => page.entries) ?? [],
    [log.data],
  );

  // Filter entries across all columns and payload
  const filteredEntries = useMemo(() => {
    if (!debouncedQuery) return entries;
    return entries.filter((entry) =>
      matchesAuditSearch(
        entry,
        debouncedQuery,
        entry.registrationId
          ? participantById.get(entry.registrationId)
          : undefined,
      ),
    );
  }, [entries, debouncedQuery, participantById]);

  // Automatic background fetching of older pages when a search query is active
  useEffect(() => {
    if (!debouncedQuery) return;

    if (
      log.hasNextPage &&
      !log.isFetchingNextPage &&
      filteredEntries.length < TARGET_MATCHES_PER_QUERY &&
      autoFetchCount < MAX_AUTO_FETCH_PAGES
    ) {
      const timer = setTimeout(() => {
        setAutoFetchCount((prev) => prev + 1);
        void log.fetchNextPage();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [
    debouncedQuery,
    log.hasNextPage,
    log.isFetchingNextPage,
    filteredEntries.length,
    autoFetchCount,
    log.fetchNextPage,
  ]);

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
        Нямате достъп до историята на промените (изисква се `system:admin` или `events:admin`).
      </p>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Събитие"
        title="История на промените"
        description="Хронология на всички редакции и действия, извършени от екипа или участниците."
      />

      {/* Filters: free-text search on top, the server-side filters below */}
      <div className="mb-4 space-y-3 rounded-lg border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9 pr-8"
              placeholder="Търсене във всички колони..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                title="Изчистване на търсенето"
              >
                <X className="size-4" />
                <span className="sr-only">Изчистване на търсенето</span>
              </button>
            ) : null}
          </div>
          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <X className="size-4" />
              Изчисти филтрите
            </Button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(18rem,1fr)]">
          {mayResolveNames ? (
            <FilterField label="Участник">
              <select
                className={SELECT_CLASS}
                value={registrationId}
                onChange={(e) => setFilter(setRegistrationId)(e.target.value)}
              >
                <option value="">Всички участници</option>
                {participantOptions.map(([id, { code, name }]) => (
                  <option key={id} value={id}>
                    {`${code} · ${name}`}
                  </option>
                ))}
              </select>
            </FilterField>
          ) : null}
          <FilterField label="Извършил">
            <select
              className={SELECT_CLASS}
              value={actorSubject}
              onChange={(e) => setFilter(setActorSubject)(e.target.value)}
            >
              <option value="">Всички</option>
              {(actors.data ?? []).map((actor) => (
                <option key={actor.subject} value={actor.subject}>
                  {actor.kind === "service"
                    ? `${actor.subject} (услуга)`
                    : (actor.name ?? actor.subject)}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Действие">
            <select
              className={SELECT_CLASS}
              value={actionFilter}
              onChange={(e) => setFilter(setActionFilter)(e.target.value)}
            >
              <option value="">Всички действия</option>
              {ACTION_FILTER_OPTIONS.map((option) => (
                <option key={option.label} value={option.label}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
          {/* Sofia calendar days, both ends inclusive */}
          <FilterField label="Период">
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                aria-label="От дата"
                className="min-w-0 flex-1 px-2"
                value={fromDay}
                max={toDay || undefined}
                onChange={(e) => setFilter(setFromDay)(e.target.value)}
              />
              <span className="text-muted-foreground">–</span>
              <Input
                type="date"
                aria-label="До дата"
                className="min-w-0 flex-1 px-2"
                value={toDay}
                min={fromDay || undefined}
                onChange={(e) => setFilter(setToDay)(e.target.value)}
              />
            </div>
          </FilterField>
        </div>
      </div>

      {/* Search feedback & auto-fetch indicators */}
      {debouncedQuery ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>
              Намерени <strong>{filteredEntries.length}</strong> {filteredEntries.length === 1 ? "съвпадение" : "съвпадения"}
              {" "}(от общо {entries.length} прегледани записа)
            </span>
          </div>

          {log.isFetchingNextPage ? (
            <div className="inline-flex items-center gap-1.5 text-primary">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Претърсване на по-стари страници…</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {log.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : log.isError ? (
        <p className="text-sm text-destructive">
          Историята на промените не можа да бъде заредена.
        </p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {hasFilters ? "Няма записи за избраните филтри." : "Няма записи."}
        </p>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {log.isFetchingNextPage ? (
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="size-5 animate-spin text-primary" />
              <p>Търсене в по-старите страници на дневника…</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p>Няма намерени записи, отговарящи на „{searchQuery}“ в заредените {entries.length} записа.</p>
              {log.hasNextPage ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAutoFetchCount(0)}
                >
                  Претърси още страници назад в историята
                </Button>
              ) : null}
            </div>
          )}
        </div>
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
                {filteredEntries.map((entry) => {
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
                          {entry.registrationId ? (
                            <ParticipantCell
                              registrationId={entry.registrationId}
                              participant={participantById.get(entry.registrationId)}
                            />
                          ) : (
                            "—"
                          )}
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

          {/* Pagination & Load More controls */}
          {log.hasNextPage ? (
            <div className="mt-4 flex flex-col items-center gap-2">
              {debouncedQuery && autoFetchCount >= MAX_AUTO_FETCH_PAGES && !log.isFetchingNextPage ? (
                <div className="text-center space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    Бяха автоматично прегледани {entries.length} записа. Има още по-стари страници.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setAutoFetchCount(0);
                      void log.fetchNextPage();
                    }}
                  >
                    Продължи претърсването в още страници
                  </Button>
                </div>
              ) : !debouncedQuery ? (
                <Button
                  variant="outline"
                  disabled={log.isFetchingNextPage}
                  onClick={() => void log.fetchNextPage()}
                >
                  {log.isFetchingNextPage ? "Зареждане…" : "Зареди още"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** The Участник cell: the registration code first, then the name. */
function ParticipantCell({
  registrationId,
  participant,
}: {
  registrationId: string;
  participant: ParticipantLabel | undefined;
}) {
  if (!participant) {
    return (
      <span className="font-mono text-xs text-muted-foreground">
        {registrationId}
      </span>
    );
  }
  return (
    <span>
      <span className="mr-2 font-mono text-xs text-muted-foreground">
        {participant.code}
      </span>
      {participant.name}
    </span>
  );
}

/** A labelled control in the filter panel; the label names the control. */
function FilterField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
