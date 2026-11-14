import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { useAuditActors, useAuditLog } from "@/application/audit";
import { useAdminEvents } from "@/application/events";
import { canAdministerSystem, useMe } from "@/application/me";
import { useEventParticipants } from "@/application/registrations";
import type { AuditEntryDto, AuditModule } from "@/core/entities";
import {
  formatSofiaDateTime,
  formatSofiaRelativeDateTime,
  sofiaDayStart,
} from "@/lib/datetime";
import {
  canManageRegistrations,
  canReadAudit,
} from "@/ui/components/accommodation/scopes";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar, PeriodFilter } from "@/ui/components/filters/FilterBar";
import { FilterSelect } from "@/ui/components/filters/ListFilters";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  ACTION_FILTER_OPTIONS,
  actionLabel,
  MODULE_LABELS,
} from "./auditLabels";
import { ModuleBadge } from "./ModuleBadge";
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

/** Maximum number of sequential pages to auto-fetch per search query burst */
const MAX_AUTO_FETCH_PAGES = 10;
/** Minimum matching rows to reach before pausing auto-fetch */
const TARGET_MATCHES_PER_QUERY = 25;

/** How a registration is listed in the per-event Участник filter. */
interface ParticipantLabel {
  code: string;
  name: string;
}

/** The Event filter's value for entries that belong to no event. */
const NO_EVENT = "none";

/**
 * Which trail the history shows: one event's (`events:admin` or
 * `system:admin`), or every event's plus the writes that belong to none
 * (`system:admin`).
 */
export type AuditHistoryScope =
  | { kind: "event"; eventId: string }
  | { kind: "global" };

/** Checks if an audit entry matches the search term across any of its columns or payload */
function matchesAuditSearch(entry: AuditEntryDto, term: string): boolean {
  if (!term) return true;

  // 1. Date & time (formatted as Sofia time), exact or as shown („вчера 14:32“)
  const dateStr = formatSofiaDateTime(entry.createdAt).toLowerCase();
  if (dateStr.includes(term)) return true;
  if (formatSofiaRelativeDateTime(entry.createdAt).includes(term)) return true;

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

  // 4. Event, module and the object the entry changed
  if (entry.eventName?.toLowerCase().includes(term)) return true;
  if (entry.module && MODULE_LABELS[entry.module].toLowerCase().includes(term)) {
    return true;
  }
  if (entry.objectName?.toLowerCase().includes(term)) return true;
  if (entry.objectDetails?.some((line) => line.toLowerCase().includes(term))) return true;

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
 * `История на промените` — the audit trail (`GET /audit-log`), newest first,
 * paged with Зареди още. The per-event view (`/events/:slug/history`)
 * and the global one (`/system/history`) are this one component: the global
 * view adds the Event column and filter (including "no event") and drops the
 * participant filter. The Module, actor, action and period filters run on the
 * server (so they cover the whole trail); the free-text search is client-side
 * over the loaded pages, with automatic background fetching of older ones.
 *
 * Event, module and the Object column (what the entry changed) arrive resolved
 * by the server. Only the per-event Участник filter's options come from
 * `useEventParticipants` (the admin participants list, `events:admin`); without
 * that scope the filter is left out rather than firing a request that 403s.
 */
export function AuditHistory({ scope }: { scope: AuditHistoryScope }) {
  const isGlobal = scope.kind === "global";
  const scopeEventId = scope.kind === "event" ? scope.eventId : "";
  const me = useMe();
  const mayRead = isGlobal ? canAdministerSystem(me.data) : canReadAudit(me.data);
  const mayResolveNames = !isGlobal && canManageRegistrations(me.data);
  const participants = useEventParticipants(scopeEventId, mayResolveNames);
  const events = useAdminEvents(isGlobal && mayRead);
  /** Global view only: "" = every event, {@link NO_EVENT}, or an event id. */
  const [eventFilter, setEventFilter] = useState("");
  const eventId = isGlobal
    ? eventFilter && eventFilter !== NO_EVENT
      ? eventFilter
      : undefined
    : scopeEventId;
  const ready = mayRead && (isGlobal || Boolean(scopeEventId));
  const actors = useAuditActors(eventId, ready);
  const [moduleFilter, setModuleFilter] = useState<AuditModule | "">("");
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
      noEvent: isGlobal && eventFilter === NO_EVENT ? true : undefined,
      module: moduleFilter || undefined,
      registrationId: registrationId || undefined,
      actorSubject: actorSubject || undefined,
      actions: ACTION_FILTER_OPTIONS.find((o) => o.label === actionFilter)
        ?.actions,
      from: fromDay ? sofiaDayStart(fromDay) : undefined,
      to: toDay ? sofiaDayStart(toDay, 1) : undefined,
    },
    ready,
  );
  const hasFilters = Boolean(
    eventFilter ||
      moduleFilter ||
      registrationId ||
      actorSubject ||
      actionFilter ||
      fromDay ||
      toDay,
  );

  /** Applies a server-side filter change and collapses any open details. */
  const setFilter =
    (set: (value: string) => void) => (value: string) => {
      set(value);
      setExpanded(new Set());
    };
  const clearFilters = () => {
    setEventFilter("");
    setModuleFilter("");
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
  }, [
    debouncedQuery,
    eventFilter,
    moduleFilter,
    registrationId,
    actorSubject,
    actionFilter,
    fromDay,
    toDay,
  ]);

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
    return entries.filter((entry) => matchesAuditSearch(entry, debouncedQuery));
  }, [entries, debouncedQuery]);

  // Automatic background fetching of older pages when a search query is active
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = log;
  useEffect(() => {
    if (!debouncedQuery) return;

    if (
      hasNextPage &&
      !isFetchingNextPage &&
      filteredEntries.length < TARGET_MATCHES_PER_QUERY &&
      autoFetchCount < MAX_AUTO_FETCH_PAGES
    ) {
      const timer = setTimeout(() => {
        setAutoFetchCount((prev) => prev + 1);
        void fetchNextPage();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [
    debouncedQuery,
    hasNextPage,
    isFetchingNextPage,
    filteredEntries.length,
    autoFetchCount,
    fetchNextPage,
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
        {isGlobal
          ? "Нямате достъп до историята на всички събития (изисква се `system:admin`)."
          : "Нямате достъп до историята на промените (изисква се `system:admin` или `events:admin`)."}
      </p>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow={isGlobal ? "Система" : "Събитие"}
        title="История на промените"
        description={
          isGlobal
            ? "Хронология на редакциите и действията във всички събития, и на тези без събитие (училища, типове събития, хотели)."
            : "Хронология на всички редакции и действия, извършени от екипа или участниците."
        }
      />

      <div className="mb-4">
        <FilterBar
          search={{
            value: searchQuery,
            onChange: setSearchQuery,
            placeholder: "Търсене във всички колони...",
          }}
          aside={
            /* Sofia calendar days */
            <PeriodFilter
              from={fromDay}
              to={toDay}
              onFromChange={setFilter(setFromDay)}
              onToChange={setFilter(setToDay)}
            />
          }
          onClear={hasFilters ? clearFilters : undefined}
        >
          {isGlobal ? (
            <FilterSelect
              label="Събитие"
              allLabel="Всички събития"
              value={eventFilter || undefined}
              onChange={(value) => setFilter(setEventFilter)(value ?? "")}
              options={[
                { value: NO_EVENT, label: "Без събитие" },
                ...(events.data ?? []).map((event) => ({
                  value: event.id,
                  label: event.shortName,
                })),
              ]}
            />
          ) : null}
          <FilterSelect
            label="Модул"
            allLabel="Всички модули"
            value={moduleFilter || undefined}
            onChange={(value) =>
              setFilter((v) => setModuleFilter(v as AuditModule | ""))(value ?? "")
            }
            options={(Object.keys(MODULE_LABELS) as AuditModule[]).map((module) => ({
              value: module,
              label: MODULE_LABELS[module],
            }))}
          />
          {mayResolveNames ? (
            <Combobox
              className="bg-card"
              ariaLabel="Участник"
              value={registrationId}
              onChange={setFilter(setRegistrationId)}
              placeholder="Всички участници"
              searchPlaceholder="Търсене на участник…"
              options={[
                { value: "", label: "Всички участници" },
                ...participantOptions.map(([id, { code, name }]) => ({
                  value: id,
                  label: `${code} · ${name}`,
                })),
              ]}
            />
          ) : null}
          <FilterSelect
            label="Извършил"
            allLabel="Всички извършили"
            value={actorSubject || undefined}
            onChange={(value) => setFilter(setActorSubject)(value ?? "")}
            options={(actors.data ?? []).map((actor) => ({
              value: actor.subject,
              label:
                actor.kind === "service"
                  ? `${actor.subject} (услуга)`
                  : (actor.name ?? actor.subject),
            }))}
          />
          <FilterSelect
            label="Действие"
            allLabel="Всички действия"
            value={actionFilter || undefined}
            onChange={(value) => setFilter(setActionFilter)(value ?? "")}
            options={ACTION_FILTER_OPTIONS.map((option) => ({
              value: option.label,
              label: option.label,
            }))}
          />
        </FilterBar>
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
                  {isGlobal ? <TableHead>Събитие</TableHead> : null}
                  <TableHead>Модул</TableHead>
                  <TableHead>Извършил</TableHead>
                  <TableHead className="w-[32ch] min-w-[32ch]">Действие</TableHead>
                  <TableHead className="min-w-[24ch]">Обект</TableHead>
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
                        <TableCell
                          className="whitespace-nowrap tabular-nums"
                          title={formatSofiaDateTime(entry.createdAt)}
                        >
                          {formatSofiaRelativeDateTime(entry.createdAt)}
                        </TableCell>
                        {isGlobal ? (
                          <TableCell>
                            {entry.eventId ? (
                              <button
                                type="button"
                                className="text-left underline-offset-2 hover:underline"
                                title="Покажи само това събитие"
                                onClick={() =>
                                  setFilter(setEventFilter)(entry.eventId!)
                                }
                              >
                                {entry.eventName ?? entry.eventId}
                              </button>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        ) : null}
                        <TableCell>
                          {entry.module ? <ModuleBadge module={entry.module} /> : "—"}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-2">
                            {entry.actorName ?? entry.actorSubject}
                            {entry.actorKind === "service" ? (
                              <Badge variant="neutral">услуга</Badge>
                            ) : null}
                          </span>
                        </TableCell>
                        {/* 32 characters wide; longer labels wrap between words. */}
                        <TableCell className="w-[32ch] min-w-[32ch] max-w-[32ch] whitespace-normal break-normal">
                          {actionLabel(entry)}
                        </TableCell>
                        {/* Several objects collapse to the first one and a „+N“
                            chip that opens the details, where all are listed. */}
                        <TableCell className="max-w-[40ch] whitespace-normal">
                          {entry.objects.length === 0 ? (
                            "—"
                          ) : (
                            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span>{entry.objects[0]}</span>
                              {entry.objects.length > 1 ? (
                                <Badge variant="neutral" asChild>
                                  <button
                                    type="button"
                                    className="cursor-pointer hover:bg-accent hover:text-accent-foreground"
                                    title={
                                      isOpen ? "Скрий" : "Покажи всички"
                                    }
                                    aria-expanded={isOpen}
                                    onClick={() => toggle(entry.id)}
                                  >
                                    +{entry.objects.length - 1}
                                  </button>
                                </Badge>
                              ) : null}
                            </span>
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
                          <TableCell colSpan={isGlobal ? 7 : 6}>
                            <div className="space-y-1 text-xs">
                              {entry.objectDetails?.length ? (
                                <ul className="space-y-0.5 text-sm">
                                  {entry.objectDetails.map((line, i) => (
                                    <li key={i}>{line}</li>
                                  ))}
                                </ul>
                              ) : entry.objects.length > 1 ? (
                                <ul className="list-disc space-y-0.5 pl-5 text-sm">
                                  {entry.objects.map((name, i) => (
                                    <li key={i}>{name}</li>
                                  ))}
                                </ul>
                              ) : null}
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
