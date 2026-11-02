import { Fragment, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  Eye,
  Pencil,
  Phone,
  Users,
} from "lucide-react";
import { useOperationalParticipants } from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { NOT_ASSIGNED_MESSAGE, useCoachScope } from "./useCoachScope";
import type {
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities/registration";
import { CompleteParentDetailsDialog } from "@/ui/components/accommodation/CompleteParentDetailsDialog";
import { ConfirmBoardedSubstituteDialog } from "@/ui/components/accommodation/ConfirmBoardedSubstituteDialog";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { PaymentSelect } from "@/ui/components/accommodation/PaymentSelect";
import { SubstituteParticipantDialog } from "@/ui/components/accommodation/SubstituteParticipantDialog";
import {
  PAYMENT_STATUS_LABELS,
  PAYMENT_UNSET_LABEL,
} from "@/ui/components/accommodation/labels";
import {
  canEditRegistrations,
  canSubstituteParticipant,
  canWritePayment,
} from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { parseReplacementFromNote } from "@/ui/lib/participantReplacement";
import { Button } from "@/ui/components/ui/button";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { toCsv, downloadCsv } from "@/ui/lib/csv";

interface InBusGroupSection {
  id: string;
  name: string;
  isUnassigned: boolean;
  activeParticipants: OperationalParticipantDto[];
  paidCount: number;
  boardedCount: number;
  totalCount: number;
}

// Плащане, ID, Имена, Клас, Телефон, Действия — group, school, city and
// guardian live in the participant card.
const COLUMN_COUNT = 6;
const PAYMENTS = Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[];
const bgCollator = new Intl.Collator("bg");

/**
 * `В автобуса` — the escort records transport paid on the bus
 * (`logistics:boarding` for their coach, `logistics:admin` for every coach).
 *
 * Implements grouped sections per travel group with counters, quick status
 * selection, substitution support, and parent completion dialog.
 */
export function InBusPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const { buses, isEscort, notAssigned } = useCoachScope(eventId);
  const me = useMe();
  const isMobile = useIsMobile();

  const mayWritePayment = canWritePayment(me.data, "transportOnBusStatus");
  const mayManageRegs = canEditRegistrations(me.data);
  const maySubstitute = canSubstituteParticipant(me.data);

  const [filters, setFilters] = useState<OpsFilters>({});
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(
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
  const [completingParentParticipant, setCompletingParentParticipant] =
    useState<OperationalParticipantDto | null>(null);

  const {
    sheets: participantActionSheets,
    openCard,
    openEdit,
  } = useParticipantActionsColumn(eventId);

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

  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const activeRows = useMemo(
    () => applyFilters(onCoach, filters, { substitutionByReplacementId }),
    [onCoach, filters, substitutionByReplacementId],
  );

  const groupedSections = useMemo<InBusGroupSection[]>(() => {
    const map = new Map<string, InBusGroupSection>();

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
          paidCount: 0,
          boardedCount: 0,
          totalCount: 0,
        };
        map.set(groupId, section);
      }

      section.activeParticipants.push(p);
      section.totalCount += 1;
      if (p.payment.transportOnBusStatus !== null) {
        section.paidCount += 1;
      }
      if (p.logistics.boardedAt !== null) {
        section.boardedCount += 1;
      }
    }

    const sections = [...map.values()].sort((a, b) => {
      const nameA = a.isUnassigned ? "яяя_Без група" : a.name;
      const nameB = b.isUnassigned ? "яяя_Без група" : b.name;
      return bgCollator.compare(nameA, nameB);
    });

    for (const sec of sections) {
      sec.activeParticipants.sort((a, b) => {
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

  const boardedCount = activeRows.filter((p) => p.logistics.boardedAt !== null).length;
  const paidCount = activeRows.filter((p) => p.payment.transportOnBusStatus !== null).length;
  const unPaidCount = activeRows.length - paidCount;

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
    const substitutionMeta = substitutionByReplacementId.get(regId);
    const replacement = parseReplacementFromNote(p.logistics.note);
    const isSubstituted = Boolean(substitutionMeta || replacement);
    return {
      regId,
      role,
      isLeader: role !== "student",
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
      isIncomplete:
        role === "student" &&
        p.registration.guardianType !== "standalone" &&
        !p.registration.parentPhoneNumber,
      // Substituted and boarded passengers stand out; "" leaves the default.
      tone: isSubstituted
        ? "bg-amber-100/60 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 border-l-4 border-l-amber-500"
        : p.logistics.boardedAt !== null
          ? "bg-emerald-50/70 hover:bg-emerald-100/80 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30"
          : "",
    };
  };
  type RowInfo = ReturnType<typeof describeRow>;

  // The table stays white: only a substitution keeps its amber edge (the
  // status column already says who boarded). Phone cards keep `tone`.
  const tableRowTone = (row: RowInfo) =>
    row.isSubstituted ? "border-l-4 border-l-amber-500 hover:bg-muted/40" : "hover:bg-muted/40";

  const groupHeader = (section: InBusGroupSection) => (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {collapsedGroups.has(section.id) ? (
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      )}
      <Users className="h-3.5 w-3.5 text-primary shrink-0" />
      <span className="truncate">{section.name}</span>
      <span className="rounded-full bg-background px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 border shrink-0">
        {section.paidCount}/{section.totalCount} платени
      </span>
      <span className="rounded-full bg-background px-1.5 py-0.2 text-[10px] font-bold text-muted-foreground border shrink-0">
        {section.boardedCount}/{section.totalCount} качени
      </span>
    </span>
  );

  const nameBlock = (p: OperationalParticipantDto, row: RowInfo) => (
    <div className="flex flex-col min-w-0 max-w-full">
      {row.isSubstituted && (
        <span className="text-muted-foreground line-through text-xs font-normal">
          {row.oldName}
        </span>
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-semibold text-foreground text-sm">{row.newName}</span>
        {row.isLeader && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-500/40">
            {PARTICIPATION_ROLE_LABELS[row.role] ?? "Ръководител"}
          </span>
        )}
      </div>
      {p.bus?.name && (
        <span className="text-[11px] text-muted-foreground font-normal">
          🚌 {p.bus.name}
        </span>
      )}
      {row.isIncomplete && (
        <button
          type="button"
          onClick={() => setCompletingParentParticipant(p)}
          className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-200 dark:hover:bg-amber-900/80 transition-colors cursor-pointer text-left w-fit"
          title="Липсват данни за родител. Натиснете за въвеждане."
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

  // `sm` on the phone cards: a finger needs a bigger target than a cursor.
  const actions = (p: OperationalParticipantDto, row: RowInfo, size: "xs" | "sm") => (
    <div className="flex flex-wrap items-center gap-1">
      <Button type="button" variant="outline" size={size} onClick={() => openCard(p)}>
        <Eye /> Детайли
      </Button>
      {mayManageRegs && (
        <Button type="button" variant="outline" size={size} onClick={() => openEdit(p)}>
          <Pencil /> Редактирай
        </Button>
      )}
      {maySubstitute && row.role === "student" && (
        <Button
          type="button"
          variant="outline"
          size={size}
          onClick={() => handleStartSubstitute(p)}
        >
          <ArrowLeftRight className="text-amber-600 dark:text-amber-400" />
          Замени
        </Button>
      )}
    </div>
  );

  if (view.isLoading || buses.isLoading) return <Skeleton className="h-96 w-full" />;
  if (notAssigned) {
    return (
      <div>
        <PageTitle>В автобуса</PageTitle>
        <p className="mt-4 text-muted-foreground">{NOT_ASSIGNED_MESSAGE}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-8">
      {/* Title & CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <PageTitle>В автобуса</PageTitle>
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
              "in-bus-payments.csv",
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
                  r.logistics.boardedAt !== null ? "Да" : "Не",
                  r.payment.transportOnBusStatus
                    ? PAYMENT_STATUS_LABELS[r.payment.transportOnBusStatus]
                    : PAYMENT_UNSET_LABEL,
                ]),
              ),
            )
          }
        >
          Експорт на плащания
        </Button>
      </div>

      {/* KPI Chips */}
      <div>
        <KpiChips
          chips={[
            {
              count: paidCount,
              label: "платили транспорт",
              tone: "bg-success/15 text-success",
            },
            {
              count: unPaidCount,
              label: "неплатили",
              tone: "bg-destructive/15 text-destructive",
            },
            {
              count: boardedCount,
              label: "качили се",
              tone: "bg-primary/15 text-primary",
            },
          ]}
        />
      </div>

      {/* Filter Bar */}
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
          value={filters.transportPayment ?? ""}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              transportPayment: e.target.value || undefined,
            }))
          }
        >
          <option value="">Всички статуси</option>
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
            <section key={`section-${section.id}`} className="space-y-2">
              <button
                type="button"
                onClick={() => toggleGroupCollapse(section.id)}
                aria-expanded={!collapsedGroups.has(section.id)}
                className="flex min-h-11 w-full items-center rounded-lg border border-border bg-muted/70 px-3 py-2 text-left text-sm font-semibold"
              >
                {groupHeader(section)}
              </button>
              {!collapsedGroups.has(section.id)
                ? section.activeParticipants.map((p) => {
                    const row = describeRow(p);
                    return (
                      <article
                        key={row.regId}
                        className={`space-y-3 rounded-lg border border-border p-3 ${
                          row.tone || "bg-card"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {nameBlock(p, row)}
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">
                            {p.registration.code}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                          <span className="text-muted-foreground">
                            Клас: {p.registration.grade ?? "—"}
                          </span>
                          {phoneLink(row)}
                        </div>
                        <label className="block space-y-1">
                          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            Плащане транспорт
                          </span>
                          <PaymentSelect
                            eventId={eventId}
                            registrationId={row.regId}
                            field="transportOnBusStatus"
                            value={p.payment.transportOnBusStatus}
                            scopeDisabled={!mayWritePayment}
                          />
                        </label>
                        {actions(p, row, "sm")}
                      </article>
                    );
                  })
                : null}
            </section>
          ))}
        </div>
      ) : (
        /* Table grouped by Travel Group; scrolls on its own so the header
           can stick, like the other tables. */
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-card shadow-2xs">
          <table className="min-w-full divide-y divide-border text-sm">
            <colgroup>
              <col className="w-36 min-w-[135px]" />
              <col className="w-16 min-w-[60px]" />
              <col className="min-w-[180px]" />
              <col className="w-20 min-w-[65px]" />
              <col className="w-28 min-w-[105px]" />
              <col className="w-48 min-w-[180px]" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-muted text-muted-foreground uppercase text-[11px] font-semibold tracking-wider">
              <tr>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  Плащане транспорт
                </th>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  ID
                </th>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  Имена
                </th>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  Клас
                </th>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  Телефон
                </th>
                <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                  Действия
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 bg-card">
              {groupedSections.map((section, sectionIdx) => (
                <Fragment key={`section-${section.id}`}>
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
                    className={`bg-muted/70 hover:bg-muted text-foreground font-semibold text-xs border-y border-border cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary ${
                      sectionIdx > 0 ? "border-t-4 border-t-border" : ""
                    }`}
                  >
                    <td colSpan={COLUMN_COUNT} className="px-3 py-1.5">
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
                            style={{
                              contentVisibility: "auto",
                              containIntrinsicSize: "0 44px",
                            }}
                            className={`group transition-colors ${tableRowTone(row)} ${row.isLeader ? "font-medium" : ""}`}
                          >
                            {/* 1. СТАТУС НА ПЛАЩАНЕ */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              <PaymentSelect
                                eventId={eventId}
                                registrationId={row.regId}
                                field="transportOnBusStatus"
                                value={p.payment.transportOnBusStatus}
                                scopeDisabled={!mayWritePayment}
                              />
                            </td>

                            {/* 2. ID */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground font-mono text-xs">
                              {p.registration.code}
                            </td>

                            {/* 3. ИМЕНА */}
                            <td className="px-2.5 py-1.5 whitespace-normal">
                              {nameBlock(p, row)}
                            </td>

                            {/* 4. КЛАС */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                              {p.registration.grade ?? "—"}
                            </td>

                            {/* 5. ТЕЛЕФОН */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {phoneLink(row)}
                            </td>

                            {/* 6. ДЕЙСТВИЯ */}
                            <td className="px-2.5 py-1.5 whitespace-nowrap">
                              {actions(p, row, "xs")}
                            </td>
                          </tr>
                        );
                      })
                    : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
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

      {/* Stage 1 Substitution Modal */}
      <SubstituteParticipantDialog
        open={substitutingParticipant !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSubstitutingParticipant(null);
            setInitialConfirmBoarded(false);
          }
        }}
        participant={substitutingParticipant}
        expectedBusId={
          filters.busId ?? substitutingParticipant?.bus?.id ?? ""
        }
        eventId={eventId}
        initialConfirmBoarded={initialConfirmBoarded}
      />

      {/* Stage 2 Complete Parent Details Dialog */}
      <CompleteParentDetailsDialog
        open={completingParentParticipant !== null}
        onOpenChange={(open) => {
          if (!open) setCompletingParentParticipant(null);
        }}
        participant={completingParentParticipant}
        eventId={eventId}
      />

      {participantActionSheets}
    </div>
  );
}
