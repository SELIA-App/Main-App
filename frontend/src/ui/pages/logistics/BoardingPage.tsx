import {
  useBoardingLiveChanges,
  useOperationalParticipants,
  useSetBoarding,
  useSetCoachNotComing,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import type {
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities/registration";
import { CallStatusToggle } from "@/ui/components/accommodation/CallStatusToggle";
import { CompleteRegistrationDialog } from "@/ui/components/accommodation/CompleteRegistrationDialog";
import { ConfirmBoardedSubstituteDialog } from "@/ui/components/accommodation/ConfirmBoardedSubstituteDialog";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { PaymentSelect } from "@/ui/components/accommodation/PaymentSelect";
import { SubstituteParticipantDialog } from "@/ui/components/accommodation/SubstituteParticipantDialog";
import {
  CALL_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_UNSET_LABEL,
  declaredTransportPayment,
} from "@/ui/components/accommodation/labels";
import {
  canManageBoarding,
  canSubstituteParticipant,
  canWriteLogisticsCallStatus,
  canWritePayment,
} from "@/ui/components/accommodation/scopes";
import {
  CoachNotComingDialog,
  type CoachNotComingIntent,
} from "@/ui/components/logistics/CoachNotComingDialog";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";
import { PageTitle } from "@/ui/components/ui/typography";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { downloadCsv, toCsv } from "@/ui/lib/csv";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { parseReplacementFromNote } from "@/ui/lib/participantReplacement";
import { TABLE_MIN_HEIGHT, useFitToViewport } from "@/ui/hooks/useFitToViewport";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Eye,
  Phone,
  UserX,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { NOT_ASSIGNED_MESSAGE, useCoachScope } from "./useCoachScope";

interface BusGroupSection {
  id: string;
  name: string;
  isUnassigned: boolean;
  activeParticipants: OperationalParticipantDto[];
  boardedCount: number;
  paidCount: number;
  /** Everyone of the group but those marked „Няма да дойде“. */
  totalCount: number;
  notComingCount: number;
}

// Статус, Плащане транспорт, Заявено плащане, ID, Имена, Клас, Телефон,
// Обаждане, Действия — group, school, city and guardian live in the
// participant card.
const COLUMN_COUNT = 9;
const DECLARED_PAYMENT_LABEL = "Заявено плащане";
// The card width (by button count) from which the action labels fit beside
// their icons — about 9rem a button, as „Няма да дойде“ needs.
const LABEL_FITS: Record<number, string> = {
  1: "",
  2: "sr-only @[19rem]:not-sr-only",
  3: "sr-only @[28rem]:not-sr-only",
};
const NOT_COMING_LABEL = "Няма да дойде";
const PAYMENTS = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];
const bgCollator = new Intl.Collator("bg");

/**
 * `Качване в автобус` — the escort marks who boarded and records transport
 * paid on the bus (`logistics:boarding` for their coach, `logistics:admin` for
 * every coach). `/in-bus`, once a separate payment screen, redirects here.
 *
 * - A table on wider screens, one card per passenger on a phone.
 * - Grouped sections per travel group with boarded / total count banner.
 * - Leader-first sorting inside each section.
 * - Quick boarding toggle button; „Няма да дойде“ from the row's actions locks
 *   the row (payment, call) until undone — only Замени stays.
 * - Logistics' own call status (Обаждане), apart from the desks'.
 * - Заявено плащане: how they said at registration the transport would be
 *   paid, beside what the escort records (never the accommodation's answer).
 * - One Детайли button: the card itself offers Редактирай to those who may.
 * - On-the-spot substitutions (⇄) with pre-boarded confirmation dialog.
 * - Scoped via useCoachScope to respect escort vs logistics admin permissions.
 */
export function BoardingPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const { buses, isEscort, notAssigned } = useCoachScope(eventId);
  const setBoarding = useSetBoarding(eventId);
  const setNotComing = useSetCoachNotComing(eventId);
  const me = useMe();
  const isMobile = useIsMobile();
  const tableBox = useFitToViewport<HTMLDivElement>(TABLE_MIN_HEIGHT);

  const mayWrite = canManageBoarding(me.data);
  const mayWritePayment = canWritePayment(me.data, "transportOnBusStatus");
  const mayWriteCall = canWriteLogisticsCallStatus(me.data);
  const maySubstitute = canSubstituteParticipant(me.data);

  const [filters, setFilters] = useState<OpsFilters>({});
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pendingRowIds, setPendingRowIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const [substitutingParticipant, setSubstitutingParticipant] =
    useState<OperationalParticipantDto | null>(null);
  const [pendingBoardedParticipant, setPendingBoardedParticipant] =
    useState<OperationalParticipantDto | null>(null);
  const [initialConfirmBoarded, setInitialConfirmBoarded] = useState(false);
  const [completingParticipant, setCompletingParticipant] =
    useState<OperationalParticipantDto | null>(null);
  const [notComingTarget, setNotComingTarget] = useState<{
    participant: OperationalParticipantDto;
    intent: CoachNotComingIntent;
  } | null>(null);

  const { sheets: participantActionSheets, openCard } = useParticipantActionsColumn(
    eventId,
    { editFromCard: true },
  );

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

  // Only participants actually on a coach appear on this screen.
  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const live = useLiveHighlight();
  const matching = useMemo(
    () => new Set(applyFilters(onCoach, filters, { substitutionByReplacementId })),
    [onCoach, filters, substitutionByReplacementId],
  );
  // A row another escort changed while on screen stays while highlighted.
  const activeRows = onCoach.filter(
    (p) => live.isKept(p.registration.id) || matching.has(p),
  );
  // Who the other escorts mark shows within seconds, without reloading the list.
  const liveStatus = useBoardingLiveChanges(eventId, Boolean(view.data), {
    saving: pendingRowIds,
    onChanged: live.highlight,
  });
  useEffect(() => live.setVisible(activeRows.map((p) => p.registration.id)));

  // Grouped structure for table sections constructed from active rows
  const groupedSections = useMemo<BusGroupSection[]>(() => {
    const map = new Map<string, BusGroupSection>();

    for (const p of activeRows) {
      const groupId = p.travelGroup?.id ?? "unassigned";
      const groupName = p.travelGroup?.name ?? "Без група (Индивидуални)";
      const isUnassigned = p.travelGroup === null;

      let section = map.get(groupId);
      if (!section) {
        section = {
          id: groupId,
          name: groupName,
          isUnassigned,
          activeParticipants: [],
          boardedCount: 0,
          paidCount: 0,
          totalCount: 0,
          notComingCount: 0,
        };
        map.set(groupId, section);
      }

      section.activeParticipants.push(p);
      if (!p.logistics.willAttend) {
        section.notComingCount += 1;
        continue;
      }
      section.totalCount += 1;
      if (p.logistics.boardedAt !== null) {
        section.boardedCount += 1;
      }
      if (p.payment.transportOnBusStatus !== null) {
        section.paidCount += 1;
      }
    }

    const sections = [...map.values()].sort((a, b) => {
      const nameA = a.isUnassigned ? "яяя_Без група" : a.name;
      const nameB = b.isUnassigned ? "яяя_Без група" : b.name;
      return bgCollator.compare(nameA, nameB);
    });

    for (const sec of sections) {
      sec.activeParticipants.sort((a, b) => {
        // „Няма да дойде“ sinks to the bottom of its group.
        if (a.logistics.willAttend !== b.logistics.willAttend) {
          return a.logistics.willAttend ? -1 : 1;
        }
        const isLeaderA = a.registration.participationRole !== "student";
        const isLeaderB = b.registration.participationRole !== "student";
        if (isLeaderA !== isLeaderB) {
          return isLeaderA ? -1 : 1;
        }
        const nameA = a.participant?.name ?? a.registration.code;
        const nameB = b.participant?.name ?? b.registration.code;
        return bgCollator.compare(nameA, nameB);
      });
    }

    return sections;
  }, [activeRows]);

  // „Няма да дойде“ counts only in its own chip.
  const comingRows = activeRows.filter((p) => p.logistics.willAttend);
  const notComingCount = activeRows.length - comingRows.length;
  const boardedCount = comingRows.filter((p) => p.logistics.boardedAt !== null).length;
  const notBoardedCount = comingRows.length - boardedCount;
  const paidCount = comingRows.filter((p) => p.payment.transportOnBusStatus !== null).length;

  const handleToggleBoarding = (registrationId: string, boarded: boolean) => {
    setPendingRowIds((prev) => new Set(prev).add(registrationId));
    setBoarding.mutate(
      { registrationId, boarded },
      {
        onSettled: () =>
          setPendingRowIds((prev) => {
            const next = new Set(prev);
            next.delete(registrationId);
            return next;
          }),
      },
    );
  };

  const handleNotComing = (registrationId: string, input: { notComing: true } | { notComing: false; board: boolean }) => {
    setNotComingTarget(null);
    setPendingRowIds((prev) => new Set(prev).add(registrationId));
    setNotComing.mutate(
      { registrationId, input },
      {
        onSettled: () =>
          setPendingRowIds((prev) => {
            const next = new Set(prev);
            next.delete(registrationId);
            return next;
          }),
      },
    );
  };

  const handleStartSubstitute = (p: OperationalParticipantDto) => {
    if (p.logistics.boardedAt !== null) {
      setPendingBoardedParticipant(p);
    } else {
      setInitialConfirmBoarded(false);
      setSubstitutingParticipant(p);
    }
  };

  // What a passenger's table row and phone card both show.
  const describeRow = (p: OperationalParticipantDto) => {
    const regId = p.registration.id;
    const role = p.registration.participationRole;
    const isBoarded = p.logistics.boardedAt !== null;
    const isNotComing = !p.logistics.willAttend;
    const substitutionMeta = substitutionByReplacementId.get(regId);
    const replacement = parseReplacementFromNote(p.logistics.note);
    const isSubstituted = Boolean(substitutionMeta || replacement);
    return {
      regId,
      role,
      isLeader: role !== "student",
      isBoarded,
      isNotComing,
      isPending: pendingRowIds.has(regId),
      isSubstituted,
      oldName: substitutionMeta
        ? substitutionMeta.originalName
        : (p.participant?.name ?? "—"),
      newName: substitutionMeta
        ? (p.participant?.name ?? "—")
        : replacement
          ? replacement.replacementName
          : (p.participant?.name ?? "—"),
      displayNote: replacement ? replacement.extraNote : p.logistics.note,
      phone: replacement?.replacementPhone || p.participant?.phone || null,
      isIncomplete: p.incomplete,
      declaredPayment: declaredTransportPayment(p.registration.payment),
      tone: isNotComing
        ? "bg-muted/60 text-muted-foreground"
        : isSubstituted
        ? "bg-amber-100/60 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 border-l-4 border-l-amber-500"
        : isBoarded
          ? "bg-emerald-50 hover:bg-emerald-100/80 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30"
          : "bg-rose-50 hover:bg-rose-100/80 dark:bg-rose-950/20 dark:hover:bg-rose-950/30",
    };
  };
  type RowInfo = ReturnType<typeof describeRow>;

  // The table stays white: only a substitution keeps its amber edge (the
  // status column already says who boarded). Phone cards keep `tone`.
  const tableRowTone = (row: RowInfo) =>
    `${row.isSubstituted ? "border-l-4 border-l-amber-500 " : ""}${row.isNotComing ? "bg-muted/50 text-muted-foreground " : ""}hover:bg-muted/40`;

  const groupHeader = (section: BusGroupSection) => (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {collapsedGroups.has(section.id) ? (
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      )}
      <Users className="h-3.5 w-3.5 text-primary shrink-0" />
      <span className="truncate">{section.name}</span>
      <span className="rounded-full bg-background px-1.5 py-0.2 text-[10px] font-bold text-muted-foreground border shrink-0">
        {section.boardedCount}/{section.totalCount} качени
      </span>
      <span className="rounded-full bg-background px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border shrink-0">
        {section.paidCount}/{section.totalCount} платени
      </span>
      {section.notComingCount > 0 ? (
        <span className="rounded-full bg-background px-1.5 py-0.2 text-[10px] font-bold text-muted-foreground border shrink-0">
          {section.notComingCount} няма да дойдат
        </span>
      ) : null}
    </span>
  );

  // „Няма да дойде“ shows grey; tapping it asks whether they come after all.
  const boardingToggle = (p: OperationalParticipantDto, row: RowInfo, sizing: string) => (
    <button
      type="button"
      disabled={!mayWrite || row.isPending}
      onClick={() =>
        row.isNotComing
          ? setNotComingTarget({ participant: p, intent: "undo" })
          : handleToggleBoarding(row.regId, !row.isBoarded)
      }
      className={`inline-flex items-center rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${sizing} ${row.isNotComing
          ? "bg-muted text-muted-foreground border border-border hover:bg-muted/70"
          : row.isBoarded
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200"
          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 hover:bg-rose-200"
        }`}
    >
      {row.isPending
        ? "..."
        : row.isNotComing
          ? NOT_COMING_LABEL
          : row.isBoarded
            ? "✓ Качил се"
            : "Не се е качил"}
    </button>
  );

  // Logistics' own call; locked while „Няма да дойде“.
  const callToggle = (p: OperationalParticipantDto, row: RowInfo) => (
    <CallStatusToggle
      module="logistics"
      eventId={eventId}
      registrationId={row.regId}
      value={p.logistics.logisticsCallStatus}
      scopeDisabled={!mayWriteCall || row.isNotComing}
    />
  );

  const roleBadge = (row: RowInfo) => (
    <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-500/40">
      {PARTICIPATION_ROLE_LABELS[row.role] ?? "Ръководител"}
    </span>
  );

  // The role badge is shown apart: under the ID on a phone card (where a
  // student has their class instead), in the Клас column of the table.
  const nameBlock = (p: OperationalParticipantDto, row: RowInfo) => (
    <div className="flex flex-col min-w-0 max-w-full">
      {row.isSubstituted && (
        <span className="text-muted-foreground line-through text-xs font-normal">
          {row.oldName}
        </span>
      )}
      <span className="flex items-center gap-1.5 font-semibold text-foreground text-sm">
        {row.newName}
        {/* Kept on screen only while highlighted: counts down to its going. */}
        {live.isKept(p.registration.id) && !matching.has(p) ? (
          <LeavingRing startedAt={live.startedAt(p.registration.id)} />
        ) : null}
      </span>
      {p.bus?.name && (
        <span className="text-[11px] text-muted-foreground font-normal">
          🚌 {p.bus.name}
        </span>
      )}
      {row.isIncomplete && (
        <button
          type="button"
          onClick={() => setCompletingParticipant(p)}
          className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-200 dark:hover:bg-amber-900/80 transition-colors cursor-pointer text-left w-fit"
          title="Регистрацията не е довършена. Натиснете за попълване."
        >
          <span>Недовършена регистрация</span>
        </button>
      )}
      {row.displayNote && (
        <span className="text-[11px] text-muted-foreground italic line-clamp-2 mt-0.5">
          {row.displayNote}
        </span>
      )}
    </div>
  );

  const phoneLink = (row: RowInfo) =>
    row.phone ? (
      <a
        href={`tel:${row.phone}`}
        className="inline-flex items-center gap-1 text-primary hover:underline font-semibold"
      >
        <Phone className="h-3 w-3 shrink-0" />
        {row.phone}
      </a>
    ) : (
      "—"
    );

  const paymentSelect = (
    p: OperationalParticipantDto,
    row: RowInfo,
    card = false,
  ) => (
    <PaymentSelect
      unsetLabel={card ? "Изберете статус плащане транспорт" : undefined}
      tall={card}
      eventId={eventId}
      registrationId={row.regId}
      field="transportOnBusStatus"
      value={p.payment.transportOnBusStatus}
      scopeDisabled={!mayWritePayment || row.isNotComing}
    />
  );

  // Phone cards: labelled buttons sharing the card's width evenly. Table:
  // icons that name themselves on hover.
  const actions = (p: OperationalParticipantDto, row: RowInfo, layout: "card" | "icons") => {
    const view = { label: "Детайли", icon: <Eye />, onClick: () => openCard(p) };
    // Only for someone not aboard and not already marked.
    const notComing =
      mayWrite && !row.isBoarded && !row.isNotComing
        ? [
          {
            label: NOT_COMING_LABEL,
            icon: <UserX />,
            onClick: () => setNotComingTarget({ participant: p, intent: "mark" }),
          },
        ]
        : [];
    const substitute =
      maySubstitute && row.role === "student"
        ? [
          {
            label: "Замени",
            icon: <ArrowLeftRight className="text-amber-600 dark:text-amber-400" />,
            onClick: () => handleStartSubstitute(p),
          },
        ]
        : [];
    // On a phone Замени sits between Детайли and Няма да дойде; in the table
    // it leads.
    const items =
      layout === "card"
        ? [view, ...substitute, ...notComing]
        : [...substitute, view, ...notComing];
    if (layout === "card") {
      // Equal columns on one line. Where the labels no longer fit (a narrow
      // phone), only the icons stay; screen readers still get the label.
      const labelClass = LABEL_FITS[items.length] ?? LABEL_FITS[3];
      return (
        <div className="@container">
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {items.map((item) => (
              <Button
                key={item.label}
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                title={item.label}
                onClick={item.onClick}
              >
                {item.icon}
                <span className={labelClass}>{item.label}</span>
              </Button>
            ))}
          </div>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1">
        {items.map((item) => (
          <Tooltip key={item.label}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={item.label}
                onClick={item.onClick}
              >
                {item.icon}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{item.label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    );
  };

  if (view.isLoading || buses.isLoading) return <Skeleton className="h-96 w-full" />;
  if (notAssigned) {
    return (
      <div>
        <PageTitle>Качване в автобус</PageTitle>
        <p className="mt-4 text-muted-foreground">{NOT_ASSIGNED_MESSAGE}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Title & CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <PageTitle>Качване в автобус</PageTitle>
            <LiveRefreshIndicator status={liveStatus} />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Автобус:{" "}
            <strong className="text-foreground">
              {filters.busId
                ? (buses.data?.find((b) => b.id === filters.busId)?.name ?? "Избран")
                : "Всички"}
            </strong>
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          // A CSV is no use on a phone; the cards switch on at the same width.
          className="hidden md:inline-flex"
          onClick={() =>
            downloadCsv(
              "transport.csv",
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
                  "АВТОБУС",
                  "КАЧИЛ СЕ",
                  "ОБАЖДАНЕ",
                  "ПЛАЩАНЕ ТРАНСПОРТ",
                ],
                activeRows.map((r) => [
                  r.registration.code,
                  r.participant?.name ?? "",
                  PARTICIPATION_ROLE_LABELS[r.registration.participationRole] ?? "",
                  r.travelGroup?.name ?? "",
                  r.school?.name ?? "",
                  r.registration.grade ? String(r.registration.grade) : "",
                  r.school?.settlement ?? "",
                  r.participant?.phone ?? "",
                  r.bus?.name ?? "",
                  !r.logistics.willAttend
                    ? NOT_COMING_LABEL
                    : r.logistics.boardedAt !== null
                      ? "Да"
                      : "Не",
                  CALL_STATUS_LABELS[r.logistics.logisticsCallStatus],
                  r.payment.transportOnBusStatus
                    ? PAYMENT_STATUS_LABELS[r.payment.transportOnBusStatus]
                    : PAYMENT_UNSET_LABEL,
                ]),
              ),
            )
          }
        >
          Експорт на транспорт
        </Button>
      </div>

      {/* KPI Chips */}
      <div>
        <KpiChips
          chips={[
            {
              count: boardedCount,
              label: "качили се",
              tone: "bg-success/15 text-success",
            },
            {
              count: notBoardedCount,
              label: "не са се качили",
              tone: "bg-destructive/15 text-destructive",
            },
            {
              count: paidCount,
              label: "платили транспорт",
              tone: "bg-success/15 text-success",
            },
            {
              count: comingRows.length - paidCount,
              label: "неплатили",
              tone: "bg-destructive/15 text-destructive",
            },
            {
              count: notComingCount,
              label: "няма да дойдат",
              tone: "bg-muted text-muted-foreground",
            },
          ]}
        />
      </div>

      {/* Filter Bar with Bus and Boarding Status Selectors */}
      <FilterBar
        activeFilterCount={countActiveFilters(filters)}
        search={filters.search ?? ""}
        searchPlaceholder="Търси..."
        onSearchChange={(search) => setFilters((f) => ({ ...f, search }))}
        onClear={() => setFilters({})}
      >
        {isEscort ? null : (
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
        )}

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.boarding ?? ""}
          onChange={(e) =>
            setFilters((f) => ({ ...f, boarding: e.target.value || undefined }))
          }
        >
          <option value="">Всички статуси на качване</option>
          <option value="boarded">Качили се</option>
          <option value="not_boarded">Не са се качили</option>
          <option value="not_coming">Няма да дойдат</option>
        </select>

        <select
          className="rounded-md border border-input bg-background px-2 py-2 text-sm"
          value={filters.transportPayment ?? ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              transportPayment: e.target.value || undefined,
            }))
          }
        >
          <option value="">Всички статуси на плащане</option>
          {PAYMENTS.map((p) => (
            <option key={p} value={p}>
              {PAYMENT_STATUS_LABELS[p]}
            </option>
          ))}
        </select>
      </FilterBar>

      {groupedSections.length === 0 ? (
        <div className="rounded-lg border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
          Няма намерени пътници.
        </div>
      ) : isMobile ? (
        /* Phone: one card per passenger, grouped by travel group */
        <div className="space-y-4">
          {groupedSections.map((section) => (
            <section
              key={`section-${section.id}`}
              className="overflow-hidden rounded-lg border border-border bg-card shadow-2xs"
            >
              <button
                type="button"
                onClick={() => toggleGroupCollapse(section.id)}
                aria-expanded={!collapsedGroups.has(section.id)}
                className="flex min-h-11 w-full items-center bg-muted/70 px-3 py-2 text-left text-sm font-semibold"
              >
                {groupHeader(section)}
              </button>
              {!collapsedGroups.has(section.id) ? (
                <div className="space-y-2 border-t border-border p-2">
                  {section.activeParticipants.map((p) => {
                    const row = describeRow(p);
                    return (
                      <article
                        key={row.regId}
                        className={`space-y-3 rounded-lg border border-border p-3 ${row.tone} ${live.isHighlighted(row.regId) ? "live-highlight" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {nameBlock(p, row)}
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="font-mono text-xs text-muted-foreground">
                              {p.registration.code}
                            </span>
                            {row.isLeader ? (
                              roleBadge(row)
                            ) : (
                              <span className="text-[10px] text-muted-foreground">
                                Клас: {p.registration.grade ?? "—"}
                              </span>
                            )}
                          </div>
                        </div>
                        {/* One line down to a 300px phone: there the label
                            gives way and the round button stays. */}
                        <div className="@container">
                          <div className="flex items-center justify-between gap-2 whitespace-nowrap text-sm">
                            {phoneLink(row)}
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <span className="hidden @[16.5rem]:inline">Обаждане:</span>
                              {callToggle(p, row)}
                            </span>
                          </div>
                        </div>
                        {boardingToggle(p, row, "min-h-11 w-full justify-center text-sm")}
                        <p className="text-sm text-muted-foreground">
                          {DECLARED_PAYMENT_LABEL}:
                          <span className="block font-medium text-foreground">{row.declaredPayment}</span>
                        </p>
                        {paymentSelect(p, row, true)}
                        {actions(p, row, "card")}
                      </article>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        /* Table grouped by Travel Group */
        <TooltipProvider>
          {/* Scrolls on its own so the header can stick, and ends at the
              window's bottom so the page does not scroll as well. */}
          <div
            ref={tableBox.ref}
            style={{ maxHeight: tableBox.height }}
            className="overflow-auto overscroll-contain rounded-lg border border-border bg-card shadow-2xs"
          >
            <table className="min-w-full divide-y divide-border text-sm">
              <colgroup>
                <col className="w-28 min-w-[105px]" />
                <col className="w-36 min-w-[135px]" />
                <col className="w-36 min-w-[120px]" />
                <col className="w-16 min-w-[60px]" />
                <col className="min-w-[180px]" />
                <col className="w-20 min-w-[65px]" />
                <col className="w-28 min-w-[105px]" />
                <col className="w-24 min-w-[80px]" />
                <col className="w-32 min-w-[120px]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-muted text-muted-foreground uppercase text-[11px] font-semibold tracking-wider">
                <tr>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Статус
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Плащане транспорт
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    {DECLARED_PAYMENT_LABEL}
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    ID
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Имена
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Клас
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Телефон
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Обаждане
                  </th>
                  <th scope="col" className="h-10 px-2.5 text-left whitespace-nowrap">
                    Действия
                  </th>
                </tr>
              </thead>
                {groupedSections.map((section, sectionIdx) => (
                  // A tbody per group: its sticky heading stays under the
                  // header only while the group scrolls past, so the next
                  // group's heading pushes it out.
                  <tbody
                    key={`section-${section.id}`}
                    className="divide-y divide-border/60 bg-card"
                  >
                    {/* Group header banner row */}
                    <tr
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleGroupCollapse(section.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleGroupCollapse(section.id);
                        }
                      }}
                      aria-expanded={!collapsedGroups.has(section.id)}
                      className={`bg-muted/70 hover:bg-muted text-foreground font-semibold text-xs border-y border-border cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${sectionIdx > 0 ? "border-t-4 border-t-border" : ""
                        }`}
                    >
                      <td
                        colSpan={COLUMN_COUNT}
                        className="sticky top-10 z-[5] bg-muted px-3 py-1.5 shadow-[0_1px_0_var(--border)]"
                      >
                        {groupHeader(section)}
                      </td>
                    </tr>

                    {/* Active participant rows */}
                    {!collapsedGroups.has(section.id)
                      ? section.activeParticipants.map((p) => {
                        const row = describeRow(p);
                        return (
                          <tr
                            key={row.regId}
                            style={{ contentVisibility: "auto", containIntrinsicSize: "0 44px" }}
                            className={`group transition-colors ${tableRowTone(row)} ${row.isLeader ? "font-medium" : ""
                              } ${live.isHighlighted(row.regId) ? "live-highlight-row" : ""}`}
                          >
                            {/* 1. СТАТУС */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {boardingToggle(p, row, "h-8 px-2.5 text-xs")}
                            </td>

                            {/* 2. ПЛАЩАНЕ ТРАНСПОРТ */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {paymentSelect(p, row)}
                            </td>

                            {/* 3. ЗАЯВЕНО ПЛАЩАНЕ */}
                            <td className="px-2.5 py-1.5 whitespace-normal text-xs text-muted-foreground">
                              {row.declaredPayment}
                            </td>

                            {/* 4. ID */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground font-mono text-xs">
                              {p.registration.code}
                            </td>

                            {/* 5. ИМЕНА */}
                            <td className="px-2.5 py-1.5 whitespace-normal">
                              {nameBlock(p, row)}
                            </td>

                            {/* 6. КЛАС */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                              {row.isLeader ? roleBadge(row) : (p.registration.grade ?? "—")}
                            </td>

                            {/* 7. ТЕЛЕФОН */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {phoneLink(row)}
                            </td>

                            {/* 8. ОБАЖДАНЕ */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {callToggle(p, row)}
                            </td>

                            {/* 9. ДЕЙСТВИЯ */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {actions(p, row, "icons")}
                            </td>
                          </tr>
                        );
                      })
                      : null}
                  </tbody>
                ))}
            </table>
          </div>
        </TooltipProvider>
      )}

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

      {/* „Замяна на участник на терен“ on the coach (ADR 0011) */}
      <SubstituteParticipantDialog
        open={substitutingParticipant !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSubstitutingParticipant(null);
            setInitialConfirmBoarded(false);
          }
        }}
        participant={substitutingParticipant}
        at="coach"
        eventId={eventId}
        initialConfirmBoarded={initialConfirmBoarded}
      />

      {/* „Недовършена регистрация“: the rest of the registration (ADR 0011) */}
      <CompleteRegistrationDialog
        onOpenChange={(open) => {
          if (!open) setCompletingParticipant(null);
        }}
        participant={completingParticipant}
        eventId={eventId}
      />

      {/* „Няма да дойде“: mark it, or undo it (aboard at once, or only clear) */}
      <CoachNotComingDialog
        participant={notComingTarget?.participant ?? null}
        intent={notComingTarget?.intent ?? "mark"}
        onCancel={() => setNotComingTarget(null)}
        onMark={() => {
          if (notComingTarget)
            handleNotComing(notComingTarget.participant.registration.id, {
              notComing: true,
            });
        }}
        onUndo={(board) => {
          if (notComingTarget)
            handleNotComing(notComingTarget.participant.registration.id, {
              notComing: false,
              board,
            });
        }}
      />

      {participantActionSheets}
    </div>
  );
}
