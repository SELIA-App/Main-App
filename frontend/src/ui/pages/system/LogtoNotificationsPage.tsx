import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, PlugZap } from "lucide-react";
import type { LogtoNotificationDto } from "@/core/entities";
import { canAdministerSystem, useMe } from "@/application/me";
import { useLogtoNotifications } from "@/application/logtoNotifications";
import { ApiError } from "@/infrastructure/http/apiClient";
import {
  formatSofiaDateTime,
  formatSofiaRelativeDateTime,
  sofiaDayStart,
} from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar, PeriodFilter } from "@/ui/components/filters/FilterBar";
import {
  FilterMultiSelect,
  FilterSelect,
} from "@/ui/components/filters/ListFilters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import {
  isFailure,
  KIND_OPTIONS,
  kindFilter,
  kindLabel,
  type NotificationKind,
  OUTCOME_BADGE,
  OUTCOME_FILTERS,
  OUTCOME_LABELS,
  TRIGGER_LABELS,
  triggerLabel,
} from "./logtoNotificationLabels";

const MIN_QUERY_LENGTH = 3;
/** Phones are searched by their digits alone (mirrors the backend). */
const PHONE_LIKE = /^[\d\s+\-()]+$/;

/** Long enough to search: 3 characters, or 3 digits for a phone. */
function isSearchable(value: string): boolean {
  const searched = PHONE_LIKE.test(value) ? value.replace(/\D/g, "") : value;
  return searched.length >= MIN_QUERY_LENGTH;
}
/** Webhooks are left out until asked for. */
const DEFAULT_KINDS: NotificationKind[] = ["email", "sms"];

/**
 * What Logto sent out (codes by e-mail/SMS and user webhooks), read from the
 * webhooks-handler service on every open and every filter change. Every
 * filter runs on the service; older pages load as the table is scrolled to
 * its end (or with Зареди още).
 */
export function LogtoNotificationsPage() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  /** None ticked = every kind. */
  const [kinds, setKinds] = useState<NotificationKind[]>(DEFAULT_KINDS);
  /** {@link TRIGGER_LABELS} keys; none = every trigger. */
  const [triggers, setTriggers] = useState<string[]>([]);
  /** An {@link OUTCOME_FILTERS} key; "" = every outcome. */
  const [outcome, setOutcome] = useState("");
  /** `yyyy-MM-dd` Sofia calendar days, both inclusive; "" = open-ended. */
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const trimmed = debounced.trim();
  const q = isSearchable(trimmed) ? trimmed : undefined;
  const query = useLogtoNotifications(
    {
      ...kindFilter(kinds),
      q,
      trigger: triggers.length > 0 ? triggers : undefined,
      outcome: OUTCOME_FILTERS[outcome]?.outcomes,
      from: fromDay ? sofiaDayStart(fromDay) : undefined,
      to: toDay ? sofiaDayStart(toDay, 1) : undefined,
    },
    canAdministerSystem(me.data),
  );
  const hasFilters = Boolean(
    kinds.join() !== DEFAULT_KINDS.join() ||
      triggers.length > 0 ||
      outcome ||
      fromDay ||
      toDay,
  );

  // New entries arriving between page loads shift later pages, so an entry
  // can come twice.
  const entries = useMemo(() => {
    const byId = new Map<number, LogtoNotificationDto>();
    for (const page of query.data?.pages ?? []) {
      for (const entry of page.entries) {
        if (!byId.has(entry.id)) byId.set(entry.id, entry);
      }
    }
    return [...byId.values()];
  }, [query.data]);
  const total = query.data?.pages.at(-1)?.total ?? 0;

  // Load the next page once the end of the table scrolls into view. A fresh
  // observer after every load reports at once if the end is still visible.
  const [end, setEnd] = useState<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  useEffect(() => {
    if (!end || !hasNextPage || isFetchingNextPage) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([visible]) => {
        if (visible?.isIntersecting) void fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [end, hasNextPage, isFetchingNextPage, fetchNextPage]);

  /** Applies a filter change and collapses any open details. */
  const setFilter =
    (set: (value: string) => void) => (value: string | undefined) => {
      set(value ?? "");
      setExpanded(new Set());
    };
  const setListFilter =
    <T,>(set: (values: T[]) => void) =>
    (values: T[]) => {
      set(values);
      setExpanded(new Set());
    };
  const clearFilters = () => {
    setKinds(DEFAULT_KINDS);
    setTriggers([]);
    setOutcome("");
    setFromDay("");
    setToDay("");
    setExpanded(new Set());
  };
  const toggleRow = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const searchFor = (value: string) => {
    setSearch(value);
    setDebounced(value);
    setExpanded(new Set());
  };

  const notConfigured =
    query.error instanceof ApiError && query.error.status === 503;

  return (
    <div>
      <PageHeader
        title="Известия от Logto"
        description="Кодове по имейл и SMS и уебкуки за потребители, изпратени от Logto. Данните се четат при всяко отваряне и търсене."
      />

      <FilterBar
        search={{
          value: search,
          onChange: searchFor,
          placeholder: "Имейл, телефон или Logto ID",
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
        <FilterMultiSelect
          label="Вид"
          allLabel="Всички видове"
          values={kinds}
          onChange={setListFilter(setKinds)}
          options={KIND_OPTIONS}
        />
        <FilterMultiSelect
          label="Повод"
          allLabel="Всички поводи"
          values={triggers}
          onChange={setListFilter(setTriggers)}
          options={Object.entries(TRIGGER_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <FilterSelect
          label="Резултат"
          allLabel="Всички резултати"
          value={outcome || undefined}
          onChange={setFilter(setOutcome)}
          options={Object.entries(OUTCOME_FILTERS).map(([value, { label }]) => ({
            value,
            label,
          }))}
        />
      </FilterBar>

      <div className="mt-4">
        {me.isLoading || query.isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : notConfigured ? (
          <EmptyState
            icon={PlugZap}
            title="Известията от Logto не са настроени"
            description="Задайте LOGTO_CONNECTORS_URL и LOGTO_CONNECTORS_TOKEN в средата на сървъра, за да се показват тук."
          />
        ) : query.isError ? (
          <p className="text-sm text-destructive">
            Известията от Logto не можаха да бъдат заредени.
          </p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {hasFilters || q !== undefined
              ? "Няма известия за избраните филтри."
              : "Няма намерени известия."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Дата и час</TableHead>
                  <TableHead>Вид</TableHead>
                  <TableHead>Повод</TableHead>
                  <TableHead>Човек</TableHead>
                  <TableHead>Резултат</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const isOpen = expanded.has(entry.id);
                  return (
                    <Fragment key={entry.id}>
                      <TableRow
                        className={cn(isFailure(entry.outcome) && "bg-destructive/5")}
                      >
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title="Детайли"
                            aria-expanded={isOpen}
                            onClick={() => toggleRow(entry.id)}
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
                          data-ph-unmask
                          className="whitespace-nowrap tabular-nums"
                          title={formatSofiaDateTime(entry.receivedAt)}
                        >
                          {formatSofiaRelativeDateTime(entry.receivedAt)}
                        </TableCell>
                        <TableCell data-ph-unmask>{kindLabel(entry)}</TableCell>
                        <TableCell data-ph-unmask>
                          {triggerLabel(entry.trigger)}
                        </TableCell>
                        <TableCell data-ph-mask>
                          <PersonCell entry={entry} onSearch={searchFor} />
                        </TableCell>
                        <TableCell data-ph-unmask>
                          <Badge variant={OUTCOME_BADGE[entry.outcome]}>
                            {OUTCOME_LABELS[entry.outcome]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                      {isOpen ? (
                        <TableRow>
                          <TableCell />
                          <TableCell colSpan={5}>
                            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
                              <dt data-ph-unmask className="text-muted-foreground">
                                Детайл
                              </dt>
                              <dd data-ph-mask className="whitespace-pre-wrap break-words">
                                {entry.detail ?? "—"}
                              </dd>
                              <dt data-ph-unmask className="text-muted-foreground">
                                Logto ID
                              </dt>
                              <dd data-ph-mask className="font-mono break-all">
                                {entry.logtoUserId ?? "—"}
                              </dd>
                              <dt data-ph-unmask className="text-muted-foreground">
                                Продължителност
                              </dt>
                              <dd data-ph-unmask>
                                {entry.durationMs === null
                                  ? "—"
                                  : `${entry.durationMs} ms`}
                              </dd>
                              <dt data-ph-unmask className="text-muted-foreground">
                                HTTP статус
                              </dt>
                              <dd data-ph-unmask>{entry.statusCode}</dd>
                              <dt data-ph-unmask className="text-muted-foreground">
                                Версия
                              </dt>
                              <dd data-ph-unmask className="font-mono">
                                {entry.appSha ?? "—"}
                              </dd>
                            </dl>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {entries.length > 0 ? (
          <div className="mt-3 flex flex-col items-center gap-2">
            <p className="text-sm text-muted-foreground">
              Показани са {entries.length} от {total} записа.
            </p>
            {/* Seen by the scroll observer above. */}
            <div ref={setEnd} />
            {isFetchingNextPage ? (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Зареждане…
              </span>
            ) : hasNextPage ? (
              <Button variant="outline" onClick={() => void fetchNextPage()}>
                Зареди още
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Name on top, recipient below; the name searches for that person's Logto ID. */
function PersonCell({
  entry,
  onSearch,
}: {
  entry: LogtoNotificationDto;
  onSearch: (value: string) => void;
}) {
  const isHook = entry.surface === "hook";
  const userId = entry.logtoUserId;
  // A hook's subject is the Logto user id; a connector's is the recipient.
  // An id that resolves to no name is shown as is, flagged "няма акаунт".
  const top = entry.userName ?? userId ?? (isHook ? entry.subject : null);
  const bottom = isHook ? null : entry.subject;

  const topNode =
    top === null ? null : userId ? (
      <button
        type="button"
        className="text-left underline-offset-2 hover:underline"
        title="Покажи известията на този човек"
        onClick={() => onSearch(userId)}
      >
        {top}
      </button>
    ) : (
      <span>{top}</span>
    );

  return (
    <div className="flex flex-col">
      {topNode ?? <span>{bottom ?? "—"}</span>}
      {topNode && bottom ? (
        <span className="text-xs text-muted-foreground">{bottom}</span>
      ) : null}
      {userId && !entry.userName ? (
        <span className="text-xs text-muted-foreground">няма акаунт</span>
      ) : null}
    </div>
  );
}
