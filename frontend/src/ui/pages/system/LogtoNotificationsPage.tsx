import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, PlugZap } from "lucide-react";
import type { LogtoNotificationDto } from "@/core/entities";
import { canAdministerSystem, useMe } from "@/application/me";
import { useLogtoNotifications } from "@/application/logtoNotifications";
import { ApiError } from "@/infrastructure/http/apiClient";
import { formatSofiaDateTime } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterChip } from "@/ui/components/filters/ListFilters";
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
  eventLabel,
  isFailure,
  KIND_FILTER_LABELS,
  kindLabel,
  notificationKind,
  type NotificationKind,
  OUTCOME_BADGE,
  OUTCOME_LABELS,
} from "./logtoNotificationLabels";

const MIN_QUERY_LENGTH = 3;
/** Phones are searched by their digits alone (mirrors the backend). */
const PHONE_LIKE = /^[\d\s+\-()]+$/;

/** Long enough to search: 3 characters, or 3 digits for a phone. */
function isSearchable(value: string): boolean {
  const searched = PHONE_LIKE.test(value) ? value.replace(/\D/g, "") : value;
  return searched.length >= MIN_QUERY_LENGTH;
}
const KINDS: NotificationKind[] = ["email", "sms", "webhook"];
const NO_ENTRIES: LogtoNotificationDto[] = [];

/**
 * What Logto sent out (codes by e-mail/SMS and user webhooks), read from the
 * webhooks-handler service on every open and every search. Kind and outcome
 * filters work on the loaded entries.
 */
export function LogtoNotificationsPage() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [kinds, setKinds] = useState<ReadonlySet<NotificationKind>>(
    () => new Set<NotificationKind>(["email", "sms"]),
  );
  const [onlyFailed, setOnlyFailed] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const trimmed = debounced.trim();
  const q = isSearchable(trimmed) ? trimmed : undefined;
  const query = useLogtoNotifications(q, canAdministerSystem(me.data));
  const entries = query.data?.entries ?? NO_ENTRIES;

  const kindCounts = useMemo(() => {
    const counts: Record<NotificationKind, number> = {
      email: 0,
      sms: 0,
      webhook: 0,
    };
    for (const entry of entries) counts[notificationKind(entry)] += 1;
    return counts;
  }, [entries]);
  const failedCount = useMemo(
    () => entries.filter((e) => isFailure(e.outcome)).length,
    [entries],
  );
  const visible = useMemo(
    () =>
      entries.filter(
        (e) =>
          kinds.has(notificationKind(e)) && (!onlyFailed || isFailure(e.outcome)),
      ),
    [entries, kinds, onlyFailed],
  );

  const toggleKind = (kind: NotificationKind) =>
    setKinds((prev) => {
      const next = new Set(prev);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  const toggleRow = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const searchFor = (value: string) => {
    setSearch(value);
    setDebounced(value);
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
      >
        <div className="col-span-full flex flex-wrap items-center gap-2">
          {KINDS.map((kind) => (
            <FilterChip
              key={kind}
              active={kinds.has(kind)}
              count={kindCounts[kind]}
              onClick={() => toggleKind(kind)}
            >
              {KIND_FILTER_LABELS[kind]}
            </FilterChip>
          ))}
          <FilterChip
            active={onlyFailed}
            count={failedCount}
            onClick={() => setOnlyFailed((v) => !v)}
          >
            Само неуспешни
          </FilterChip>
        </div>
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
        ) : visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {entries.length === 0
              ? "Няма намерени известия."
              : "Няма известия за избраните филтри."}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Час</TableHead>
                  <TableHead>Вид</TableHead>
                  <TableHead>Повод</TableHead>
                  <TableHead>Човек</TableHead>
                  <TableHead>Резултат</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((entry) => {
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
                        >
                          {formatSofiaDateTime(entry.receivedAt)}
                        </TableCell>
                        <TableCell data-ph-unmask>{kindLabel(entry)}</TableCell>
                        <TableCell data-ph-unmask>
                          {eventLabel(entry.event)}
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

        {query.data ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {q === undefined
              ? "Показани са последните 100 записа."
              : query.data.truncated
                ? "Показани са първите 1000 съвпадения — уточнете търсенето."
                : null}
          </p>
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
