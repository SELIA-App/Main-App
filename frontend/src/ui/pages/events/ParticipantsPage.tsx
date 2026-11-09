import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { useCategories } from "@/application/events";
import {
  useOperationalParticipants,
  useSetArrivalStatus,
  useSetAttendanceIntent,
  useSetBoarding,
  useSetCallStatus,
  useSetLogisticsCallStatus,
  useSetPayment,
  useSetStaffNote,
} from "@/application/accommodation";
import { qk } from "@/application/queryKeys";
import { useSchools } from "@/application/schools";
import { useTransportOptions } from "@/application/transportOptions";
import { apiClient, gateways } from "@/services/container";
import { unwrap } from "@/infrastructure/http/apiClient";
import { canScore, useMe } from "@/application/me";
import {
  useAdminCancelRegistration,
  useAdminSetRegistrationStatus,
  useAdminUpdateRegistration,
  useAdminUpdateParticipantProfile,
  useEventParticipants,
  useExportParticipantTable,
  useParticipantRows,
} from "@/application/registrations";
import { useJuryAssignments } from "@/application/scoringAdmin";
import {
  CANCELLATION_REASON_MAX_LENGTH,
  CANCELLATION_REASON_INPUT_MAX_LENGTH,
  getCancellationReasonError,
  isCancelledRegistrationStatus,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUSES,
  type EventParticipant,
  type ParticipantTableReport,
  type RegistrationStatus,
} from "@/core/entities";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";

import {
  AdminParticipantsView,
  type AdminParticipant,
  type ParticipantDetailsActions,
  type ScoreState,
} from "@/ui/pages/events/views/AdminParticipantsView";
import {
  ExpandedParticipantsView,
  type ExportFormat,
} from "@/ui/pages/events/views/ExpandedParticipantsView";
import { downloadCsv } from "@/ui/lib/csv";
import { participantTableCsv } from "@/ui/lib/participantTableExport";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import {
  emptyAdminParticipantFilters,
  filterAdminParticipants,
  type AdminParticipantFilters,
} from "@/ui/lib/adminParticipantFiltering";
import {
  closeExpandedTable,
  openExpandedTable,
  wantsCancelledRegistrations,
  type ExpandedTableConfig,
} from "@/ui/lib/expandedParticipantTable";
import type { ParticipantColumnContext } from "@/ui/lib/participantColumns";
import type { ParticipantsSearch } from "@/ui/lib/participantsSearch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Button } from "@/ui/components/ui/button";
import { Label } from "@/ui/components/ui/label";
import { Textarea } from "@/ui/components/ui/textarea";

function displayName(p: EventParticipant): string {
  return (
    [
      p.participant?.givenName,
      p.participant?.middleName,
      p.participant?.familyName,
    ]
      .filter((n) => !!n)
      .join(" ") ||
    p.participant?.username ||
    p.registration.logtoSubject
  );
}

/** Labels for the drilldown filter arriving from the Overview KPIs. */
const FILTER_LABELS: Record<string, string> = {
  confirmed: "Потвърдени",
  waitlisted: "В изчакване",
  cancelled_by_participant: "Отказани от участника",
  cancelled_by_admin: "Отказани от администратор",
  cancelled: "Отказани",
  attended: "Присъстващи",
};

export function ParticipantsPage() {
  const { eventId, eventSlug } = useScopedEvent();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as ParticipantsSearch;
  const { filter } = search;
  const expanded = search.expanded !== undefined;
  const filters = useMemo<AdminParticipantFilters>(() => ({
    search: search.search ?? "",
    categoryId: search.categoryId ?? "",
    subcategoryId: search.subcategoryId ?? "",
    additionalCategoryId: search.additionalCategoryId ?? "",
    busId: search.busId ?? "",
    schoolId: search.schoolId ?? "",
    city: search.city ?? "",
    role: search.role ?? "",
    boarding: search.boarding ?? "",
    arrival: search.arrival ?? "",
    submitted: search.submitted ?? "",
  }), [search.search, search.categoryId, search.subcategoryId, search.additionalCategoryId, search.busId,
    search.schoolId, search.city, search.role, search.boarding, search.arrival,
    search.submitted]);
  const updateSearch = useCallback((patch: Record<string, string | undefined>, replace = true) =>
    navigate({
      to: "/events/$eventSlug/participants",
      params: { eventSlug },
      search: { ...search, ...patch },
      replace,
    }), [navigate, eventSlug, search]);
  const participants = useOperationalParticipants(eventId);
  // The operational projection excludes cancelled registrations. Keep their
  // history and cancellation actor available in the admin roster.
  const history = useEventParticipants(eventId || undefined);
  const participantRows = useParticipantRows(eventId || undefined, expanded);
  const cancelledRows = useParticipantRows(
    eventId || undefined,
    expanded && wantsCancelledRegistrations(search.expanded, participantRows.data?.groups ?? []),
    true,
  );
  const exportTable = useExportParticipantTable(eventId || undefined);
  const downloadTable = (format: ExportFormat, report: ParticipantTableReport) => {
    if (format === "csv") {
      downloadCsv(`participants-${eventSlug}.csv`, participantTableCsv(report));
      return;
    }
    exportTable.mutate(report, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `participants-${eventSlug}.xlsx`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      },
      onError: () => toast.error("Неуспешно изтегляне на таблицата."),
    });
  };
  const categories = useCategories(eventId || undefined);
  const schools = useSchools();
  const transportOptions = useTransportOptions(eventId || undefined);
  const subcategories = useQueries({
    queries: (categories.data ?? []).map((category) => ({
      queryKey: qk.subcategories(category.id),
      queryFn: () => gateways.categories.listSubcategories(category.id),
    })),
  });
  const queryClient = useQueryClient();
  const refreshParticipants = () =>
    queryClient.invalidateQueries({
      queryKey: qk.accommodationParticipants(eventId),
    });
  const arrival = useSetArrivalStatus(eventId);
  const boarding = useSetBoarding(eventId);
  const attendanceIntent = useSetAttendanceIntent(eventId);
  const callStatus = useSetCallStatus(eventId);
  const logisticsCallStatus = useSetLogisticsCallStatus(eventId);
  const payment = useSetPayment(eventId);
  const note = useSetStaffNote(eventId);
  const badge = useMutation({
    mutationFn: (vars: { registrationId: string; issued: boolean }) =>
      unwrap(
        apiClient.events[":eventId"].participants[
          ":registrationId"
        ].badge.$post({
          param: { eventId, registrationId: vars.registrationId },
          json: { issued: vars.issued },
        }),
      ),
    onSuccess: refreshParticipants,
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Неуспешна промяна"),
  });
  const jury = useJuryAssignments(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const setStatus = useAdminSetRegistrationStatus(eventId);
  const updateProfile = useAdminUpdateParticipantProfile(eventId);
  const cancel = useAdminCancelRegistration(eventId);
  const me = useMe();
  const showScore = canScore(me.data);
  const mySubject = me.data?.subject;

  const selectedId = search.participant ?? null;
  const setSelectedId = (id: string | null) =>
    updateSearch({ participant: id ?? undefined }, false);
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [scoringParticipant, setScoringParticipant] = useState<{
    code: string;
    name: string;
  }>();
  const [cancellationId, setCancellationId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const cancellationReasonError = cancellationReason
    ? getCancellationReasonError(cancellationReason)
    : null;

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Неуспешна промяна");

  const categoryName = useMemo(() => {
    const map = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [categories.data]);

  const subcategoryNames = useMemo(() => new Map(
    subcategories.flatMap((result) => (result.data ?? []).map((item) => [item.id, item.name] as const)),
  ), [subcategories]);
  const columnContext = useMemo<ParticipantColumnContext>(() => {
    const categoryNames = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    const questions = (transportOptions.data ?? []).toSorted((a, b) => a.sortOrder - b.sortOrder);
    return {
      categoryName: (id) => categoryNames.get(id) ?? null,
      subcategoryName: (id) => subcategoryNames.get(id) ?? null,
      transportQuestionIds: (type) => questions.filter((q) => q.transportationType === type).map((q) => q.id),
    };
  }, [categories.data, subcategoryNames, transportOptions.data]);
  const schoolNames = useMemo(() => new Map(
    (schools.data ?? []).map((school) => [school.id, school.fullName] as const),
  ), [schools.data]);
  const schoolShortNames = useMemo(() => new Map(
    (schools.data ?? []).map((school) => [school.id, school.shortName?.trim() || null] as const),
  ), [schools.data]);

  const rows: AdminParticipant[] = useMemo(() => {
    // The viewer's own jury assignments decide who they may score — mirrors the
    // backend's `loadScorable` check (category, with a category-wide assignment
    // covering all its subcategories).
    const mine = (jury.data ?? []).filter((a) => a.jurySubject === mySubject);
    const scoreStateFor = (r: EventParticipant["registration"]): ScoreState => {
      if (!r.categoryId) return "no-category";
      const assigned = mine.some(
        (a) =>
          a.categoryId === r.categoryId &&
          (a.subcategoryId === null || a.subcategoryId === r.subcategoryId),
      );
      return assigned ? "assignable" : "unassigned";
    };

    const operational = participants.data?.participants ?? [];
    const operationalById = new Map(
      operational.map((p) => [p.registration.id, p]),
    );
    const historyById = new Map(
      (history.data ?? []).map((p) => [p.registration.id, p]),
    );
    const all = [
      ...operational.map((p) => ({
        ...p,
        cancellationActor:
          historyById.get(p.registration.id)?.cancellationActor ?? null,
      })),
      ...(history.data ?? []).filter(
        (p) => !operationalById.has(p.registration.id),
      ),
    ];
    return all.map((p) => ({
      id: p.registration.id,
      code: p.registration.code,
      name: displayName(p),
      email: p.participant?.email ?? "—",
      phone: p.participant?.phone ?? "—",
      category: categoryName(p.registration.categoryId),
      subcategoryName: p.registration.subcategoryId
        ? subcategoryNames.get(p.registration.subcategoryId) ?? null : null,
      schoolName: (p.registration.schoolId
        ? schoolNames.get(p.registration.schoolId)
        : null) ?? operationalById.get(p.registration.id)?.school?.name ?? null,
      schoolShortName: p.registration.schoolId
        ? schoolShortNames.get(p.registration.schoolId) ?? null
        : null,
      role: PARTICIPATION_ROLE_LABELS[p.registration.participationRole],
      teacherSubject:
        p.registration.participationRole === "teacher"
          ? typeof p.participant?.customData?.teacherSubject === "string"
            ? p.participant.customData.teacherSubject
            : "—"
          : null,
      status: p.registration.status,
      attended: p.registration.attended,
      turnedInAt: p.registration.turnedInAt,
      cancellationReason: p.registration.cancellationReason,
      cancelledAt: p.registration.cancelledAt,
      cancelledBySubject: p.registration.cancelledBySubject,
      cancellationActorName:
        p.cancellationActor?.name ?? p.cancellationActor?.username ?? null,
      scoreState: scoreStateFor(p.registration),
      registration: p.registration,
      profile: p.participant,
      operational: operationalById.get(p.registration.id) ?? null,
    }));
  }, [participants.data, history.data, categoryName, subcategoryNames, schoolNames, schoolShortNames, jury.data, mySubject]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: rows.length,
      confirmed: 0,
      waitlisted: 0,
      cancelled_by_participant: 0,
      cancelled_by_admin: 0,
    };
    for (const r of rows) {
      if (counts[r.status] !== undefined) counts[r.status]++;
    }
    return counts;
  }, [rows]);

  const activeStatus =
    filter && REGISTRATION_STATUSES.includes(filter as RegistrationStatus)
      ? (filter as RegistrationStatus)
      : null;

  const filtered = useMemo(() => {
    let list = rows;
    if (filter === "attended") list = list.filter((r) => r.attended);
    // Overview drilldown: every cancellation, by the participant or an admin.
    else if (filter === "cancelled")
      list = list.filter((r) => isCancelledRegistrationStatus(r.status));
    else if (filter) list = list.filter((r) => r.status === filter);
    return filterAdminParticipants(list, filters);
  }, [rows, filters, filter]);

  useEffect(() => {
    // The simple table's drawer selection waits, untouched, while the expanded table is open.
    if (!expanded && selectedId && participants.isSuccess && history.isSuccess &&
      !filtered.some((row) => row.id === selectedId)) {
      void updateSearch({ participant: undefined });
    }
  }, [expanded, selectedId, participants.isSuccess, history.isSuccess, filtered, updateSearch]);

  // Edits made from the details sheet refresh the expanded table's rows too.
  useEffect(() => {
    if (!expanded) return;
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "success") {
        void queryClient.invalidateQueries({ queryKey: qk.participantRows(eventId) });
      }
    });
  }, [expanded, eventId, queryClient]);

  const loading = participants.isLoading || history.isLoading;
  const error = participants.isError || history.isError
    ? "Неуспешно зареждане на участниците."
    : undefined;
  const detailActions: ParticipantDetailsActions = {
    participantDetails: {
      categories: categories.data ?? [],
      subcategories: subcategories.flatMap((result) => result.data ?? []),
      schools: schools.data ?? [],
      transportOptions: transportOptions.data ?? [],
      principal: me.data,
      onSaveRegistration: async (id, input) => {
        try {
          await update.mutateAsync({ id, input });
          await refreshParticipants();
          toast.success("Регистрацията е обновена");
        } catch (error) {
          onError(error);
          throw error;
        }
      },
      onSaveProfile: async (id, input) => {
        await updateProfile.mutateAsync({ id, input });
        toast.success("Личните данни са обновени");
      },
      logisticsUpdating:
        arrival.isPending ||
        boarding.isPending ||
        attendanceIntent.isPending ||
        callStatus.isPending ||
        logisticsCallStatus.isPending ||
        payment.isPending ||
        note.isPending ||
        badge.isPending,
      onArrivalChange: (registrationId, status) =>
        arrival.mutate({ registrationId, status }),
      onBoardingChange: (registrationId, boarded) =>
        boarding.mutate({ registrationId, boarded }),
      onAttendanceIntentChange: (registrationId, willAttend) =>
        attendanceIntent.mutate({ registrationId, willAttend }),
      onCallStatusChange: (registrationId, status) =>
        callStatus.mutate({ registrationId, callStatus: status }),
      onLogisticsCallStatusChange: (registrationId, status) =>
        logisticsCallStatus.mutate({ registrationId, callStatus: status }),
      onPaymentChange: (registrationId, input) =>
        payment.mutate({ registrationId, ...input }),
      onBadgeChange: (registrationId, issued) =>
        badge.mutate({ registrationId, issued }),
      onSaveNote: async (registrationId, value) => {
        await note.mutateAsync({ registrationId, note: value });
        toast.success("Бележката е запазена");
      },
    },
    showScore,
    updating: update.isPending || setStatus.isPending,
    onStatusChange: (id, status: RegistrationStatus) => {
      if (status === "cancelled_by_admin") {
        setCancellationId(id);
        setCancellationReason("");
      } else if (status === "cancelled_by_participant") {
        return;
      } else {
        setStatus.mutate(
          { id, status },
          { onError, onSuccess: refreshParticipants },
        );
      }
    },
    onScore: (id) => {
      const p = rows.find((x) => x.id === id);
      setScoringId(id);
      setScoringParticipant(p ? { code: p.code, name: p.name } : undefined);
    },
    onOpenJury: () =>
      navigate({
        to: "/scoring/$eventSlug/jury",
        params: { eventSlug },
      }),
  };
  const setExpanded = (open: boolean) =>
    navigate({
      to: "/events/$eventSlug/participants",
      params: { eventSlug },
      search: open ? openExpandedTable(search) : closeExpandedTable(search),
    });
  const setExpandedConfig = (config: ExpandedTableConfig) =>
    navigate({
      to: "/events/$eventSlug/participants",
      params: { eventSlug },
      search: { ...search, expanded: config },
    });

  return (
    <div className={expanded ? "flex min-h-0 flex-1 flex-col" : undefined}>
      {expanded ? (
        <ExpandedParticipantsView
          param={search.expanded}
          list={participantRows.data}
          withCancelled={cancelledRows.data}
          context={columnContext}
          loading={participantRows.isLoading || cancelledRows.isLoading}
          error={participantRows.isError || cancelledRows.isError ? "Неуспешно зареждане на участниците." : undefined}
          onChange={setExpandedConfig}
          onClose={() => setExpanded(false)}
          onExport={downloadTable}
          exporting={exportTable.isPending}
          detailsFor={(id) => rows.find((row) => row.id === id) ?? null}
          {...detailActions}
        />
      ) : (
        <AdminParticipantsView
          participants={filtered}
          allParticipants={rows}
          selectedId={selectedId}
          onSelect={setSelectedId}
          filters={filters}
          onFilterChange={(key, value) => updateSearch({
            [key]: value || undefined,
            ...(key === "categoryId" ? { subcategoryId: undefined } : {}),
          })}
          onClearFilters={() => updateSearch({ ...Object.fromEntries(
            Object.keys(emptyAdminParticipantFilters).map((key) => [key, undefined]),
          ), filter: undefined })}
          loading={loading}
          error={error}
          {...detailActions}
          activeStatus={activeStatus}
          filterValue={filter}
          statusCounts={statusCounts}
          onFilterStatus={(st) => updateSearch({ filter: st ?? undefined, arrival: undefined, submitted: undefined })}
          onQuickView={(view) => updateSearch({
            filter: undefined,
            arrival: view === "notArrived" && filters.arrival !== "no" ? "no" : undefined,
            submitted: view === "notSubmitted" && filters.submitted !== "no" ? "no" : undefined,
          })}
          filterLabel={
            filter && !activeStatus
              ? (FILTER_LABELS[filter] ?? filter)
              : undefined
          }
          onClearFilter={() => updateSearch({ filter: undefined })}
          onExpand={() => setExpanded(true)}
          onExport={() =>
            navigate({
              to: "/events/$eventSlug/export",
              params: { eventSlug },
            })
          }
          onAddParticipant={() =>
            navigate({
              to: "/events/$eventSlug/add-participant",
              params: { eventSlug },
            })
          }
        />
      )}

      {showScore && (
        <ScoreParticipantSheet
          registrationId={scoringId}
          participantCode={scoringParticipant?.code}
          participantName={scoringParticipant?.name}
          onOpenChange={(open) => {
            if (!open) setScoringId(null);
          }}
        />
      )}

      <Dialog
        open={Boolean(cancellationId)}
        onOpenChange={(open) => {
          if (!open && !cancel.isPending) setCancellationId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Отказ на регистрация</DialogTitle>
            <DialogDescription>
              При отказ от администратор участникът няма да може да се
              регистрира повторно за това събитие. Причината не е задължителна.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-cancellation-reason">
              Причина (незадължително)
            </Label>
            <Textarea
              id="admin-cancellation-reason"
              value={cancellationReason}
              maxLength={CANCELLATION_REASON_INPUT_MAX_LENGTH}
              onChange={(event) => setCancellationReason(event.target.value)}
              placeholder="Въведете причина…"
              disabled={cancel.isPending}
              aria-invalid={Boolean(cancellationReasonError)}
              aria-describedby="admin-cancellation-reason-message"
            />
            <p
              id="admin-cancellation-reason-message"
              className={
                cancellationReasonError
                  ? "text-xs text-destructive"
                  : "text-xs text-muted-foreground"
              }
            >
              {cancellationReasonError ??
                `Незадължително: до ${CANCELLATION_REASON_MAX_LENGTH} символа на кирилица.`}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancellationId(null)}
              disabled={cancel.isPending}
            >
              Отказ
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!cancellationId || cancel.isPending) return;
                cancel.mutate(
                  {
                    id: cancellationId,
                    reason: cancellationReason.trim() || undefined,
                  },
                  {
                    onSuccess: () => {
                      void refreshParticipants();
                      setCancellationId(null);
                      setCancellationReason("");
                      toast.success("Регистрацията е отказана");
                    },
                    onError,
                  },
                );
              }}
              disabled={cancel.isPending || Boolean(cancellationReasonError)}
            >
              {cancel.isPending ? "Отказване…" : "Откажи регистрацията"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
