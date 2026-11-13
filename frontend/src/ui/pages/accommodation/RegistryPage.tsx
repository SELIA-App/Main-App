import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, ChevronDown, ChevronRight, Eye, MessageSquare, Pencil, Phone, UserPlus, Users } from "lucide-react";
import {
  useBuses,
  useEventHotels,
  useOperationalParticipants,
  useRegistryLiveChanges,
  useSetArrivalStatus,
} from "@/application/accommodation";
import { useCategories } from "@/application/events";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  ArrivalStatus,
  OperationalParticipantDto,
} from "@/core/entities/accommodation";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities/registration";
import { CompleteRegistrationDialog } from "@/ui/components/accommodation/CompleteRegistrationDialog";
import { ConfirmBoardedSubstituteDialog } from "@/ui/components/accommodation/ConfirmBoardedSubstituteDialog";
import {
  GroupNoteDialog,
  type NoteGroup,
} from "@/ui/components/accommodation/GroupNoteDialog";
import { SubstituteParticipantDialog } from "@/ui/components/accommodation/SubstituteParticipantDialog";
import { parseReplacementFromNote } from "@/ui/lib/participantReplacement";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import {
  ACCOMMODATION_KIND_LABELS,
  ARRIVAL_STATUS_LABELS,
  AWAITING_PLACEMENT_LABEL,
  placementLabel,
} from "@/ui/components/accommodation/labels";
import {
  canAddParticipant,
  canEditRegistrations,
  canExportRegistry,
  canManageArrivals,
  canSubstituteAtRegistry,
  canSubstituteParticipant,
  canWriteGroupNote,
  canWriteStaffNote,
} from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { PageTitle } from "@/ui/components/ui/typography";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { CategoryWithExtras } from "@/ui/components/accommodation/CategoryWithExtras";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { useFitToViewport } from "@/ui/hooks/useFitToViewport";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import {
  AWAITING_PLACEMENT,
  OWN_ACCOMMODATION,
  applyFilters,
  countActiveFilters,
  type OpsFilters,
} from "@/ui/lib/filtering";
import { toCsv, downloadCsv } from "@/ui/lib/csv";

interface RegistryGroupSection {
  id: string;
  name: string;
  /** The group's staff note; null for the „Без група“ section. */
  note: string | null;
  participants: OperationalParticipantDto[];
  arrivedCount: number;
}

const STATUSES: ArrivalStatus[] = [
  "not_boarded",
  "boarded",
  "arrived",
  "not_coming",
];

const ROW_TONE: Record<ArrivalStatus, string> = {
  arrived:
    "bg-emerald-50/70 hover:bg-emerald-100/80 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30",
  boarded:
    "bg-amber-50/70 hover:bg-amber-100/80 dark:bg-amber-950/20 dark:hover:bg-amber-950/30",
  not_coming:
    "bg-rose-50/70 hover:bg-rose-100/80 dark:bg-rose-950/20 dark:hover:bg-rose-950/30",
  not_boarded: "hover:bg-muted/40",
};

const SELECT_TONE: Record<ArrivalStatus, string> = {
  arrived:
    "border-emerald-500/40 bg-emerald-50/60 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-800 font-semibold",
  boarded:
    "border-amber-500/40 bg-amber-50/60 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800 font-semibold",
  not_coming:
    "border-rose-500/40 bg-rose-50/60 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200 dark:border-rose-800 font-semibold",
  not_boarded: "border-input bg-background text-muted-foreground",
};

const HEADERS = [
  "Статус",
  "Код",
  "Имена",
  "Клас",
  "Град",
  "Категория",
  "Настаняване",
  "Автобус",
  "Придружител",
  "Действия",
];

/**
 * The least height of the table. Kept low so that on short screens (laptops,
 * scaled displays) the table still ends at the window's bottom and only it
 * scrolls, not the page as well; it gives way only below a handful of rows.
 */
const REGISTRY_TABLE_MIN_HEIGHT = 240;

/** The status filter's „Очаквани“: everyone still to come — not yet arrived
 * and not marked „Няма да дойде“ (the same people as the „нерегистрирани“ chip). */
const EXPECTED = "expected";
type StatusFilter = ArrivalStatus | typeof EXPECTED | "";

function matchesStatus(status: ArrivalStatus, filter: StatusFilter): boolean {
  if (!filter) return true;
  if (filter === EXPECTED) return status === "not_boarded" || status === "boarded";
  return status === filter;
}

const bgCollator = new Intl.Collator("bg");

/**
 * `Регистратура` — the arrivals desk (`accommodation:arrivals`, and the
 * accommodation admin). The legacy layout: one compact responsive table
 * grouped by travel group, leaders first, with the arrival status as an inline
 * select per row. "Добави участник" registers someone on the spot and
 * "Експорт на регистратура" downloads the list, both for the accommodation
 * admin only (the desk itself substitutes instead); a student without parent
 * details is marked "Недовършена регистрация" and opens the
 * short parent-details view.
 */
export function RegistryPage() {
  const { eventId, eventSlug } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const hotels = useEventHotels(eventId);
  // Scope-aware (see `useBuses`): the coach filter renders for every role.
  const buses = useBuses(eventId);
  const categories = useCategories(eventId);
  const setStatus = useSetArrivalStatus(eventId);
  const me = useMe();
  // `POST …/arrival` is `accommodation:arrivals|admin`: gate the СТАТУС select
  // on it directly so a bookmarked URL renders it disabled, not live-and-403ing.
  const mayWrite = canManageArrivals(me.data);
  const mayEdit = canEditRegistrations(me.data);
  const maySubstitute = canSubstituteAtRegistry(me.data);
  const mayComplete = canSubstituteParticipant(me.data);
  const mayNote = canWriteStaffNote(me.data);
  const mayGroupNote = canWriteGroupNote(me.data);
  const [noteGroup, setNoteGroup] = useState<NoteGroup | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const tableBox = useFitToViewport<HTMLDivElement>(REGISTRY_TABLE_MIN_HEIGHT);
  const toggleGroup = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [filters, setFilters] = useState<OpsFilters>({});
  const [arrivalStatus, setArrivalStatus] = useState<StatusFilter>("");
  // `setStatus` is one mutation shared by every row, so in-flight writes are
  // tracked per row: only the row being written disables.
  const [pendingRowIds, setPendingRowIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  /** „Недовършена регистрация“ open; `thenArrive` when „Пристигнал“ opened it. */
  const [completing, setCompleting] = useState<{
    participant: OperationalParticipantDto;
    thenArrive: boolean;
  } | null>(null);
  const [substitutingParticipant, setSubstitutingParticipant] =
    useState<OperationalParticipantDto | null>(null);
  const [pendingBoardedParticipant, setPendingBoardedParticipant] =
    useState<OperationalParticipantDto | null>(null);
  const [initialConfirmBoarded, setInitialConfirmBoarded] = useState(false);

  const {
    sheets: participantActionSheets,
    openCard,
    openEdit,
    openNote,
  } = useParticipantActionsColumn(eventId, {
    withNote: true,
    additionalCategories: true,
  });

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories.data ?? []) map.set(c.id, c.name);
    return map;
  }, [categories.data]);

  const substitutionByReplacementId = useMemo(() => {
    const map = new Map<string, { originalName: string; originalCode: string }>();
    for (const h of view.data?.historicalSubstitutions ?? []) {
      const match = /\[ref:([a-f0-9-]+)/i.exec(h.registration.cancellationReason ?? "");
      if (match?.[1]) {
        map.set(match[1], {
          originalName: h.participant?.name ?? h.registration.code,
          originalCode: h.registration.code,
        });
      }
    }
    return map;
  }, [view.data?.historicalSubstitutions]);

  // Travel group, then leaders (every role but student), then name.
  const sorted = useMemo(
    () =>
      [...(view.data?.participants ?? [])].sort((a, b) => {
        const groupCmp = bgCollator.compare(
          a.travelGroup?.name ?? "яяя_Без група",
          b.travelGroup?.name ?? "яяя_Без група",
        );
        if (groupCmp !== 0) return groupCmp;
        const leaderA = a.registration.participationRole !== "student";
        const leaderB = b.registration.participationRole !== "student";
        if (leaderA !== leaderB) return leaderA ? -1 : 1;
        return bgCollator.compare(
          a.participant?.name ?? a.registration.code,
          b.participant?.name ?? b.registration.code,
        );
      }),
    [view.data],
  );

  const substitutedCount = useMemo(() => {
    return (view.data?.participants ?? []).filter((p) => {
      const regId = p.registration.id;
      const replacement = parseReplacementFromNote(p.logistics.note);
      const substitutionMeta = substitutionByReplacementId.get(regId);
      return Boolean(substitutionMeta || replacement);
    }).length;
  }, [view.data?.participants, substitutionByReplacementId]);

  const matching = useMemo(
    () =>
      new Set(
        applyFilters(sorted, filters, { substitutionByReplacementId }).filter(
          (r) => matchesStatus(r.logistics.status, arrivalStatus),
        ),
      ),
    [sorted, filters, arrivalStatus, substitutionByReplacementId],
  );
  const live = useLiveHighlight();
  // A row another desk changed while on screen stays while highlighted.
  const rows = sorted.filter(
    (p) => live.isKept(p.registration.id) || matching.has(p),
  );
  useEffect(() => live.setVisible(rows.map((p) => p.registration.id)));
  // Who the other desks register shows within seconds, without reloading the list.
  const liveStatus = useRegistryLiveChanges(eventId, Boolean(view.data), {
    saving: pendingRowIds,
    onChanged: live.highlight,
  });

  const sections = useMemo(() => {
    const map = new Map<string, RegistryGroupSection>();
    for (const p of rows) {
      const id = p.travelGroup?.id ?? "unassigned";
      let section = map.get(id);
      if (!section) {
        section = {
          id,
          name: p.travelGroup?.name ?? "Без група (Индивидуални)",
          note: p.travelGroup?.note ?? null,
          participants: [],
          arrivedCount: 0,
        };
        map.set(id, section);
      }
      section.participants.push(p);
      if (p.logistics.status === "arrived") section.arrivedCount += 1;
    }
    return [...map.values()];
  }, [rows]);

  function changeStatus(registrationId: string, status: ArrivalStatus) {
    // An Incomplete registration is completed before the arrival (ADR 0011).
    const participant = view.data?.participants.find(
      (p) => p.registration.id === registrationId,
    );
    if (status === "arrived" && participant?.incomplete) {
      setCompleting({ participant, thenArrive: true });
      return;
    }
    markStatus(registrationId, status);
  }

  function markStatus(registrationId: string, status: ArrivalStatus) {
    setPendingRowIds((prev) => new Set(prev).add(registrationId));
    setStatus.mutate(
      { registrationId, status },
      {
        onSettled: () =>
          setPendingRowIds((prev) => {
            const next = new Set(prev);
            next.delete(registrationId);
            return next;
          }),
      },
    );
  }

  const handleStartSubstitute = (p: OperationalParticipantDto) => {
    if (p.logistics.boardedAt !== null || p.logistics.status === "boarded") {
      setPendingBoardedParticipant(p);
    } else {
      setInitialConfirmBoarded(false);
      setSubstitutingParticipant(p);
    }
  };

  // Gate on categories too: otherwise every КАТЕГОРИЯ cell would flash "—"
  // before the names land.
  if (view.isLoading || categories.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  const t = view.data?.totals;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <PageTitle>Регистратура</PageTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Регистрация на участниците при пристигане
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LiveRefreshIndicator status={liveStatus} />
          {canAddParticipant(me.data) ? (
            <Button size="sm" asChild>
              <Link
                to="/accommodation/$eventSlug/add-participant"
                params={{ eventSlug }}
              >
                <UserPlus className="mr-1.5 size-4" />
                Добави участник
              </Link>
            </Button>
          ) : null}
          {canExportRegistry(me.data) ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadCsv(
                  "registry.csv",
                  toCsv(
                    [
                      "ID",
                      "ИМЕНА",
                      "РОЛЯ",
                      "ГРУПА",
                      "УЧИЛИЩЕ",
                      "КЛАС",
                      "ГРАД",
                      "ТЕЛЕФОН",
                      "КАТЕГОРИЯ",
                      "НАСТАНЯВАНЕ",
                      "АВТОБУС",
                      "СТАТУС",
                    ],
                    rows.map((r) => [
                      r.registration.code,
                      r.participant?.name ?? "",
                      PARTICIPATION_ROLE_LABELS[r.registration.participationRole] ?? "",
                      r.travelGroup?.name ?? "",
                      r.school?.name ?? "",
                      r.registration.grade ? String(r.registration.grade) : "",
                      r.school?.settlement ?? "",
                      r.participant?.phone ?? "",
                      r.registration.categoryId
                        ? (categoryName.get(r.registration.categoryId) ?? "")
                        : "",
                      r.registration.accommodationType
                        ? placementLabel(r.registration.accommodationType, r.hotel)
                        : "",
                      r.bus?.name ?? "",
                      ARRIVAL_STATUS_LABELS[r.logistics.status] ?? r.logistics.status,
                    ]),
                  ),
                )
              }
            >
              Експорт на регистратура
            </Button>
          ) : null}
        </div>
      </div>

      {t ? (
        <KpiChips
          chips={[
            {
              // Still expected, not yet arrived: `not_coming` rows will never
              // arrive, so they don't count as remaining work.
              count: t.total - t.arrived - t.notComing,
              label: "нерегистрирани",
            },
            {
              count: t.notComing,
              label: "няма да дойдат",
              tone: "bg-destructive/15 text-destructive",
            },
            { count: t.organisedTransport, label: "с автобус" },
            {
              count: t.arrived,
              label: "регистрирани",
              tone: "bg-success/15 text-success",
            },
            {
              count: substitutedCount,
              label: "заменени",
              tone: "bg-amber-100/90 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
            },
          ]}
        />
      ) : null}

      <FilterBar
        activeFilterCount={
          countActiveFilters(filters) + (arrivalStatus ? 1 : 0)
        }
        resultCount={{ shown: rows.length, total: sorted.length }}
        search={filters.search ?? ""}
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => {
          setFilters({});
          setArrivalStatus("");
        }}
      >
        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.hotel ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, hotel: e.target.value || undefined }))
          }
        >
          <option value="">Всички хотели</option>
          {(hotels.data ?? []).map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          <option value={AWAITING_PLACEMENT}>{AWAITING_PLACEMENT_LABEL}</option>
          <option value={OWN_ACCOMMODATION}>{ACCOMMODATION_KIND_LABELS.personal}</option>
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.busId ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, busId: e.target.value || undefined }))
          }
        >
          <option value="">Всички автобуси</option>
          {(buses.data ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={arrivalStatus}
          onChange={(e) => setArrivalStatus(e.target.value as StatusFilter)}
        >
          <option value="">Всички статуси</option>
          <option value={EXPECTED}>Очаквани</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {ARRIVAL_STATUS_LABELS[s]}
            </option>
          ))}
        </select>

        <select
          className={`rounded-md border border-input bg-background px-2 py-2 text-sm ${
            filters.onlySubstituted
              ? "border-amber-500 bg-amber-500/10 font-bold text-amber-950 dark:text-amber-200 ring-1 ring-amber-500/30"
              : ""
          }`}
          value={filters.onlySubstituted ? "substituted" : ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              onlySubstituted: e.target.value === "substituted" ? true : undefined,
            }))
          }
        >
          <option value="">Всички участници</option>
          <option value="substituted">
            Само заменени {substitutedCount > 0 ? `(${substitutedCount})` : ""}
          </option>
        </select>
      </FilterBar>

      {/* Scrolls on its own and ends at the window's bottom edge, so the page
          does not scroll as well; the header and each group's title stay in
          view. */}
      <div
        ref={tableBox.ref}
        style={{ maxHeight: tableBox.height }}
        className="overflow-auto overscroll-contain rounded-lg border border-border bg-card shadow-2xs"
      >
        <table className="min-w-full border-separate border-spacing-0 text-xs sm:text-sm">
          <colgroup>
            <col className="w-44 min-w-[150px]" />
            <col className="w-24 min-w-[80px]" />
            <col className="min-w-[200px]" />
            <col className="w-24 min-w-[80px]" />
            <col className="w-28 min-w-[90px]" />
            <col className="w-40 min-w-40" />
            <col className="w-32 min-w-[110px]" />
            <col className="w-28 min-w-[100px]" />
            <col className="min-w-[130px]" />
            <col className="w-32 min-w-[120px]" />
          </colgroup>
          <thead className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <tr>
              {HEADERS.map((header) => (
                <th
                  key={header}
                  scope="col"
                  // `h-10`: each group's title sticks right under it (`top-10`).
                  className={`sticky top-0 z-20 h-10 whitespace-nowrap border-b border-border bg-muted px-2.5 py-0 ${header === "Действия" ? "text-right" : "text-left"}`}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          {rows.length === 0 ? (
            <tbody className="bg-card">
              <tr>
                <td
                  colSpan={HEADERS.length}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Няма намерени участници.
                </td>
              </tr>
            </tbody>
          ) : (
            sections.map((section, index) => {
              const isCollapsed = collapsed.has(section.id);
              return (
                <tbody
                  key={section.id}
                  className="bg-card [&>tr>td]:border-b [&>tr>td]:border-border/60"
                >
                  {/* Collapses on a click, like the groups at „Качване в автобус“. */}
                  <tr
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleGroup(section.id)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleGroup(section.id);
                      }
                    }}
                    aria-expanded={!isCollapsed}
                    className="cursor-pointer select-none text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                  >
                    <td
                      colSpan={HEADERS.length}
                      className={`sticky top-10 z-[5] bg-muted px-3 py-1.5 shadow-[0_1px_0_var(--border)] ${index > 0 ? "border-t-4 border-t-border" : ""}`}
                    >
                      {/* Stays at the left edge while the table scrolls sideways. */}
                      <span className="sticky left-3 flex w-fit min-w-0 max-w-[calc(100vw-4rem)] flex-wrap items-center gap-1.5">
                        {isCollapsed ? (
                          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <Users className="size-3.5 shrink-0 text-primary" />
                        <span className="truncate">{section.name}</span>
                        <span className="shrink-0 rounded-full border bg-background px-1.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                          {section.arrivedCount}/{section.participants.length}{" "}
                          регистрирани
                        </span>
                        {section.id !== "unassigned" && (mayGroupNote || section.note) ? (
                          <button
                            type="button"
                            disabled={!mayGroupNote}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteGroup({
                                id: section.id,
                                name: section.name,
                                note: section.note,
                              });
                            }}
                            className="relative inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
                            title={section.note ? "Коментар за групата (има)" : "Коментар за групата"}
                          >
                            <MessageSquare className="size-3.5" />
                            {section.note ? (
                              <span
                                aria-hidden
                                className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-success"
                              />
                            ) : null}
                          </button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                  {/* Below the title, not in it: the title stays one line high. */}
                  {section.note && !isCollapsed ? (
                    <tr>
                      <td
                        colSpan={HEADERS.length}
                        className="bg-muted/40 px-3 py-1"
                      >
                        <span className="sticky left-3 block w-fit max-w-[calc(100vw-4rem)] whitespace-pre-wrap break-words pl-10 text-[11px] italic text-muted-foreground">
                          {section.note}
                        </span>
                      </td>
                    </tr>
                  ) : null}
                  {isCollapsed ? null : section.participants.map((p) => {
                    const registrationId = p.registration.id;
                    const role = p.registration.participationRole;
                    const status = p.logistics.status;
                    const isLeader = role !== "student";
                    const substitutionMeta = substitutionByReplacementId.get(registrationId);
                    const replacement = parseReplacementFromNote(p.logistics.note);
                    const isSubstituted = Boolean(substitutionMeta || replacement);
                    const oldName = substitutionMeta
                      ? substitutionMeta.originalName
                      : (p.participant?.name ?? "—");
                    const newName = substitutionMeta
                      ? (p.participant?.name ?? "—")
                      : (replacement ? replacement.replacementName : (p.participant?.name ?? "—"));
                    const displayNote = replacement ? replacement.extraNote : p.logistics.note;

                    const isIncomplete = p.incomplete;
                    const guardianName =
                      p.guardian?.name ||
                      (p.registration.guardianType !== "standalone"
                        ? p.registration.guardianName ||
                          p.registration.parentName
                        : null);
                    const guardianPhone =
                      p.guardian?.phone ||
                      (p.registration.guardianType !== "standalone"
                        ? p.registration.guardianPhoneNumber ||
                          p.registration.parentPhoneNumber
                        : null);

                    const rowBg = isSubstituted
                      ? "bg-amber-100/60 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 border-l-4 border-l-amber-500"
                      : ROW_TONE[status];
                    const phone = replacement?.replacementPhone ?? p.participant?.phone;

                    return (
                      <tr
                        key={registrationId}
                        className={`transition-colors ${rowBg} ${
                          isLeader ? "font-medium" : ""
                        } ${live.isHighlighted(registrationId) ? "live-highlight-row" : ""}`}
                      >
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          <select
                            className={`w-full min-w-[140px] rounded-md border px-2 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${SELECT_TONE[status]}`}
                            value={status}
                            disabled={!mayWrite || pendingRowIds.has(registrationId)}
                            onChange={(e) =>
                              changeStatus(
                                registrationId,
                                e.target.value as ArrivalStatus,
                              )
                            }
                          >
                            {STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {ARRIVAL_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-mono text-xs font-normal text-muted-foreground">
                          {p.registration.code}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex flex-col min-w-0 max-w-full">
                            {isSubstituted && (
                              <span className="text-muted-foreground line-through text-xs font-normal whitespace-nowrap">
                                {oldName}
                              </span>
                            )}
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="whitespace-nowrap text-sm font-semibold text-foreground">
                                {newName}
                              </span>
                              {/* Kept only while highlighted: counts down to its going. */}
                              {live.isKept(registrationId) && !matching.has(p) ? (
                                <LeavingRing startedAt={live.startedAt(registrationId)} />
                              ) : null}
                            </div>
                            {phone ? (
                              <a
                                href={`tel:${phone}`}
                                className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              >
                                <Phone className="size-3 shrink-0" />
                                <PhoneCell phone={phone} />
                              </a>
                            ) : null}
                            {isIncomplete ? (
                              <button
                                type="button"
                                disabled={!mayComplete}
                                onClick={() => setCompleting({ participant: p, thenArrive: false })}
                                className="mt-1 inline-flex w-fit cursor-pointer items-center rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-left text-[10px] font-bold text-amber-900 transition-colors hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/80 dark:text-amber-200 dark:hover:bg-amber-900/80"
                                title="Регистрацията не е довършена. Натиснете за попълване."
                              >
                                Недовършена регистрация
                              </button>
                            ) : null}
                            {displayNote ? (
                              <span className="mt-0.5 line-clamp-2 block text-[11px] font-normal italic text-muted-foreground">
                                {displayNote}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-muted-foreground">
                          {isLeader ? (
                            <span className="rounded border border-amber-500/40 bg-amber-500/20 px-1.5 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                              {PARTICIPATION_ROLE_LABELS[role] ?? "Ръководител"}
                            </span>
                          ) : (
                            (p.registration.grade ?? "—")
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-muted-foreground">
                          {p.school?.settlement ?? "—"}
                        </td>
                        <td className="w-40 min-w-40 max-w-40 break-words px-2.5 py-1.5 text-muted-foreground">
                          <CategoryWithExtras
                            mainName={
                              p.registration.categoryId
                                ? (categoryName.get(p.registration.categoryId) ?? null)
                                : null
                            }
                            additional={p.registration.additionalCategories}
                            main={
                              p.registration.categoryId ? (
                                (categoryName.get(p.registration.categoryId) ?? (
                                  <span
                                    className="italic"
                                    title="Категорията не бе намерена (изтрита или невалидна)"
                                  >
                                    Неизв. категория
                                  </span>
                                ))
                              ) : (
                                "—"
                              )
                            }
                          />
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-muted-foreground">
                          {placementLabel(p.registration.accommodationType, p.hotel)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-muted-foreground">
                          {p.bus?.name ?? "—"}
                        </td>
                        <td className="px-2.5 py-1.5 text-muted-foreground">
                          {guardianName ? (
                            <div>
                              <span>{guardianName}</span>
                              {guardianPhone ? (
                                <span className="block text-xs">
                                  <PhoneCell phone={guardianPhone} />
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-muted-foreground">
                          <div className="flex items-center justify-end gap-1">
                            {maySubstitute && role === "student" && (
                              <button
                                type="button"
                                onClick={() => handleStartSubstitute(p)}
                                className="inline-flex items-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                                title="Замени участник на терен (⇄)"
                              >
                                <ArrowLeftRight className="size-3.5 text-amber-600 dark:text-amber-400" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!mayNote}
                              onClick={() => openNote(p)}
                              className="relative inline-flex items-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                              title={p.logistics.note ? "Бележка (има)" : "Бележка"}
                            >
                              <MessageSquare className="size-3.5" />
                              {p.logistics.note ? (
                                <span
                                  aria-hidden
                                  className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-success"
                                />
                              ) : null}
                            </button>
                            <button
                              type="button"
                              disabled={!mayEdit}
                              onClick={() => openCard(p)}
                              className="inline-flex items-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                              title="Преглед на картон"
                            >
                              <Eye className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!mayEdit}
                              onClick={() => openEdit(p)}
                              className="inline-flex items-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                              title="Редактирай"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })
          )}
        </table>
      </div>

      {/* Confirm Boarded Substitution Dialog */}
      <ConfirmBoardedSubstituteDialog
        participant={pendingBoardedParticipant}
        open={pendingBoardedParticipant !== null}
        onCancel={() => setPendingBoardedParticipant(null)}
        onConfirm={() => {
          const p = pendingBoardedParticipant;
          setPendingBoardedParticipant(null);
          if (p) {
            setInitialConfirmBoarded(true);
            setSubstitutingParticipant(p);
          }
        }}
      />

      {/* „Замяна на участник на терен“ at the Registry (ADR 0011) */}
      <SubstituteParticipantDialog
        open={substitutingParticipant !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSubstitutingParticipant(null);
            setInitialConfirmBoarded(false);
          }
        }}
        participant={substitutingParticipant}
        at="registry"
        eventId={eventId}
        initialConfirmBoarded={initialConfirmBoarded}
      />

      {/* „Недовършена регистрация“ (ADR 0011) */}
      <CompleteRegistrationDialog
        onOpenChange={(open) => {
          if (!open) setCompleting(null);
        }}
        participant={completing?.participant ?? null}
        eventId={eventId}
        submitLabel={completing?.thenArrive ? "Запази и отбележи пристигане" : "Запази"}
        onCompleted={(p) => {
          if (completing?.thenArrive) markStatus(p.registration.id, "arrived");
        }}
      />

      <GroupNoteDialog
        eventId={eventId}
        group={noteGroup}
        onOpenChange={(open) => {
          if (!open) setNoteGroup(null);
        }}
      />

      {participantActionSheets}
    </div>
  );
}
