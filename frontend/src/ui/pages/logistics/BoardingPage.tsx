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
import {
  useOperationalParticipants,
  useSetBoarding,
} from "@/application/accommodation";
import { useMe } from "@/application/me";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { NOT_ASSIGNED_MESSAGE, useCoachScope } from "./useCoachScope";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities/registration";
import { FilterBar } from "@/ui/components/accommodation/FilterBar";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { PhoneCell } from "@/ui/components/accommodation/PhoneCell";
import {
  canManageBoarding,
  canEditRegistrations,
  canSubstituteParticipant,
} from "@/ui/components/accommodation/scopes";
import { useParticipantActionsColumn } from "@/ui/components/accommodation/useParticipantActionsColumn";
import { SubstituteParticipantDialog } from "@/ui/components/accommodation/SubstituteParticipantDialog";
import { ConfirmBoardedSubstituteDialog } from "@/ui/components/accommodation/ConfirmBoardedSubstituteDialog";
import { CompleteParentDetailsDialog } from "@/ui/components/accommodation/CompleteParentDetailsDialog";
import { parseReplacementFromNote } from "@/ui/lib/participantReplacement";
import { applyFilters, countActiveFilters, type OpsFilters } from "@/ui/lib/filtering";
import { Button } from "@/ui/components/ui/button";
import { PageTitle } from "@/ui/components/ui/typography";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { toCsv, downloadCsv } from "@/ui/lib/csv";
import { TaskGuideLink } from "@/ui/components/logistics/TaskGuideLink";

interface BusGroupSection {
  id: string;
  name: string;
  isUnassigned: boolean;
  activeParticipants: OperationalParticipantDto[];
  boardedCount: number;
  totalCount: number;
}

const bgCollator = new Intl.Collator("bg");

/**
 * `Качване в автобус` — marking who boarded (`logistics:boarding` for their
 * coach, `logistics:admin` for every coach).
 *
 * Implements mobile-friendly bus table layout:
 * - A genuine responsive table (overflow-x-auto) on both desktop and mobile.
 * - Grouped sections per travel group with boarded / total count banner.
 * - Leader-first sorting inside each section.
 * - Quick boarding toggle button.
 * - On-the-spot substitutions (⇄) with pre-boarded confirmation dialog.
 * - Scoped via useCoachScope to respect escort vs logistics admin permissions.
 */
export function BoardingPage() {
  const { eventId } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const { buses, isEscort, notAssigned } = useCoachScope(eventId);
  const setBoarding = useSetBoarding(eventId);
  const me = useMe();

  const mayWrite = canManageBoarding(me.data);
  const mayManageRegs = canEditRegistrations(me.data);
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

  // Only participants actually on a coach appear on this screen.
  const onCoach = useMemo(
    () => (view.data?.participants ?? []).filter((p) => p.bus !== null),
    [view.data],
  );
  const activeRows = useMemo(() => applyFilters(onCoach, filters), [onCoach, filters]);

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
          totalCount: 0,
        };
        map.set(groupId, section);
      }

      section.activeParticipants.push(p);
      section.totalCount += 1;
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
  const notBoardedCount = activeRows.length - boardedCount;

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

  const handleStartSubstitute = (p: OperationalParticipantDto) => {
    if (p.logistics.boardedAt !== null) {
      setPendingBoardedParticipant(p);
    } else {
      setInitialConfirmBoarded(false);
      setSubstitutingParticipant(p);
    }
  };

  if (view.isLoading || buses.isLoading) return <Skeleton className="h-96 w-full" />;
  if (notAssigned) {
    return (
      <div>
        <PageTitle>Качване в автобус</PageTitle>
        <p className="mt-4 text-muted-foreground">{NOT_ASSIGNED_MESSAGE}</p>
        <TaskGuideLink articleSlug="bus-boarding" />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-8">
      {/* Title & CSV Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <PageTitle>Качване в автобус</PageTitle>
          <TaskGuideLink articleSlug="bus-boarding" />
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
          <option value="">Всички</option>
          <option value="boarded">Качили се</option>
          <option value="not_boarded">Не са се качили</option>
        </select>
      </FilterBar>

      {/* Responsive Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-2xs">
        <table className="min-w-full divide-y divide-border text-xs sm:text-sm">
          <colgroup>
            <col className="w-28 min-w-[105px]" />
            <col className="w-16 min-w-[60px]" />
            <col className="min-w-[180px]" />
            <col className="w-28 min-w-[105px]" />
            <col className="min-w-[140px]" />
            <col className="w-20 min-w-[65px]" />
            <col className="w-24 min-w-[80px]" />
            <col className="w-28 min-w-[105px]" />
            <col className="min-w-[130px]" />
            <col className="w-24 min-w-[90px]" />
          </colgroup>
          <thead className="bg-muted text-muted-foreground uppercase text-[11px] font-semibold tracking-wider">
            <tr>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Статус
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                ID
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Имена
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Група
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Училище
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Клас
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Град
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Телефон
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-left whitespace-nowrap">
                Придружител
              </th>
              <th
                scope="col"
                className="px-2.5 py-2.5 text-center whitespace-nowrap"
              >
                Действия
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60 bg-background">
            {groupedSections.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-muted-foreground">
                  Няма намерени пътници.
                </td>
              </tr>
            ) : (
              groupedSections.map((section, sectionIdx) => (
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
                    <td colSpan={10} className="px-3 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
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
                        </span>
                      </div>
                    </td>
                  </tr>

                  {/* Active participant rows */}
                  {!collapsedGroups.has(section.id)
                    ? section.activeParticipants.map((p) => {
                    const regId = p.registration.id;
                    const role = p.registration.participationRole;
                    const isLeader = role !== "student";
                    const isBoarded = p.logistics.boardedAt !== null;
                    const isPending = pendingRowIds.has(regId);
                    const substitutionMeta = substitutionByReplacementId.get(regId);
                    const replacement = parseReplacementFromNote(p.logistics.note);
                    const isSubstituted = Boolean(substitutionMeta || replacement);
                    const oldName = substitutionMeta
                      ? substitutionMeta.originalName
                      : (p.participant?.name ?? "—");
                    const newName = substitutionMeta
                      ? (p.participant?.name ?? "—")
                      : (replacement ? replacement.replacementName : (p.participant?.name ?? "—"));
                    const displayNote = replacement ? replacement.extraNote : p.logistics.note;

                    const isIncomplete =
                      role === "student" &&
                      p.registration.guardianType !== "standalone" &&
                      !p.registration.parentPhoneNumber;

                    const rowBg = isSubstituted
                      ? "bg-amber-100/60 hover:bg-amber-100/90 dark:bg-amber-950/40 dark:hover:bg-amber-950/60 border-l-4 border-l-amber-500"
                      : isBoarded
                        ? "bg-emerald-50 hover:bg-emerald-100/80 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30"
                        : "bg-rose-50 hover:bg-rose-100/80 dark:bg-rose-950/20 dark:hover:bg-rose-950/30";

                    return (
                      <tr
                        key={regId}
                        style={{ contentVisibility: "auto", containIntrinsicSize: "0 44px" }}
                        className={`group transition-colors ${rowBg} ${isLeader ? "font-medium" : ""}`}
                      >
                        {/* 1. СТАТУС */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!mayWrite || isPending}
                            onClick={() => handleToggleBoarding(regId, !isBoarded)}
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                              isBoarded
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-200"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 hover:bg-rose-200"
                            }`}
                          >
                            {isPending
                              ? "..."
                              : isBoarded
                                ? "✓ Качил се"
                                : "Не се е качил"}
                          </button>
                        </td>

                        {/* 2. ID */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground font-mono text-xs">
                          {p.registration.code}
                        </td>

                        {/* 3. ИМЕНА */}
                        <td className="px-2.5 py-1.5 whitespace-normal">
                          <div className="flex flex-col min-w-0 max-w-full">
                            {isSubstituted && (
                              <span className="text-muted-foreground line-through text-xs font-normal whitespace-nowrap">
                                {oldName}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-foreground text-sm whitespace-nowrap">
                                {newName}
                              </span>
                              {isLeader && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-500/40">
                                  {PARTICIPATION_ROLE_LABELS[role] ?? "Ръководител"}
                                </span>
                              )}
                            </div>
                            {isIncomplete && (
                              <button
                                type="button"
                                onClick={() => setCompletingParentParticipant(p)}
                                className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 hover:bg-amber-200 dark:hover:bg-amber-900/80 transition-colors cursor-pointer text-left w-fit"
                                title="Липсват данни за родител. Натиснете за въвеждане."
                              >
                                <span>Недовършена регистрация</span>
                              </button>
                            )}
                            {displayNote && (
                              <span className="text-[11px] text-muted-foreground italic line-clamp-2 mt-0.5">
                                {displayNote}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. ГРУПА */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                          <div>{p.travelGroup?.name ?? "—"}</div>
                          {!filters.busId && p.bus?.name && (
                            <div className="text-[11px] text-muted-foreground font-normal">
                              🚌 {p.bus.name}
                            </div>
                          )}
                        </td>

                        {/* 5. УЧИЛИЩЕ */}
                        <td className="px-2.5 py-1.5 whitespace-normal text-muted-foreground max-w-[200px]">
                          {p.school?.name ?? "—"}
                        </td>

                        {/* 6. КЛАС */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                          {p.registration.grade ?? "—"}
                        </td>

                        {/* 7. ГРАД */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                          {p.school?.settlement ?? "—"}
                        </td>

                        {/* 8. ТЕЛЕФОН */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          {replacement?.replacementPhone || p.participant?.phone ? (
                            <a
                              href={`tel:${replacement?.replacementPhone ?? p.participant?.phone}`}
                              className="inline-flex items-center gap-1 text-primary hover:underline font-semibold"
                            >
                              <Phone className="h-3 w-3 shrink-0" />
                              {replacement?.replacementPhone ?? p.participant?.phone}
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>

                        {/* 9. ПРИДРУЖИТЕЛ */}
                        <td className="px-2.5 py-1.5 whitespace-normal text-muted-foreground">
                          {(() => {
                            const isStandalone =
                              p.registration.guardianType === "standalone";
                            const guardianName =
                              p.guardian?.name ||
                              (!isStandalone
                                ? p.registration.guardianName ||
                                  p.registration.parentName
                                : null);
                            const guardianPhone =
                              p.guardian?.phone ||
                              (!isStandalone
                                ? p.registration.guardianPhoneNumber ||
                                  p.registration.parentPhoneNumber
                                : null);
                            return guardianName ? (
                              <div>
                                <span>{guardianName}</span>
                                {guardianPhone && (
                                  <span className="block text-xs">
                                    <PhoneCell phone={guardianPhone} />
                                  </span>
                                )}
                              </div>
                            ) : (
                              "—"
                            );
                          })()}
                        </td>

                        {/* 10. ДЕЙСТВИЯ */}
                        <td className="px-2.5 py-1.5 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-1">
                            {maySubstitute && role === "student" && (
                              <button
                                type="button"
                                onClick={() => handleStartSubstitute(p)}
                                className="inline-flex items-center p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                title="Замени участник на терен (⇄)"
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              </button>
                            )}
                            {mayManageRegs && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openCard(p)}
                                  className="inline-flex items-center p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                  title="Преглед на картон"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="inline-flex items-center p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                  title="Редактирай"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                : null}
              </Fragment>
              ))
            )}
          </tbody>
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
