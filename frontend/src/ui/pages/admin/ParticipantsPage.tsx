import { useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import { canScore, useMe } from "@/application/me";
import {
  useAdminCancelRegistration,
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import { useJuryAssignments } from "@/application/scoringAdmin";
import {
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUSES,
  type EventParticipant,
  type RegistrationStatus,
} from "@/core/entities";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";

import {
  AdminParticipantsView,
  type AdminParticipant,
  type ScoreState,
} from "@/ui/pages/admin/views/AdminParticipantsView";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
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
    p.participant?.name ?? p.participant?.username ?? p.registration.logtoSubject
  );
}

/** Labels for the drilldown filter arriving from the Overview KPIs. */
const FILTER_LABELS: Record<string, string> = {
  confirmed: "Потвърдена",
  waitlisted: "Очаква допускане",
  cancelled_by_participant: "Отказана от участника",
  cancelled_by_admin: "Отказана от администратор",
  attended: "Регистриран на място",
};

export function ParticipantsPage() {
  const { eventId, eventSlug } = useScopedEvent();
  const navigate = useNavigate();
  const { filter } = useSearch({ strict: false }) as { filter?: string };
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const jury = useJuryAssignments(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const cancel = useAdminCancelRegistration(eventId);
  const me = useMe();
  const showScore = canScore(me.data);
  const mySubject = me.data?.subject;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [scoringLabel, setScoringLabel] = useState<string>();
  const [cancellationId, setCancellationId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");


  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Неуспешна промяна");

  const categoryName = useMemo(() => {
    const map = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [categories.data]);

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

    return (participants.data ?? []).map((p) => ({
      id: p.registration.id,
      code: p.registration.code,
      name: displayName(p),
      email: p.participant?.email ?? "—",
      phone: p.participant?.phone ?? "—",
      category: categoryName(p.registration.categoryId),
      role: PARTICIPATION_ROLE_LABELS[p.registration.participationRole],
      teacherSubject:
        p.registration.participationRole === "teacher"
          ? typeof p.participant?.customData?.teacherSubject === "string"
            ? p.participant.customData.teacherSubject
            : "—"
          : null,
      status: p.registration.status,
      attended: p.registration.attended,
      cancellationReason: p.registration.cancellationReason,
      cancelledAt: p.registration.cancelledAt,
      cancelledBySubject: p.registration.cancelledBySubject,
      cancellationActorName:
        p.cancellationActor?.name ?? p.cancellationActor?.username ?? null,
      scoreState: scoreStateFor(p.registration),
    }));
  }, [participants.data, categoryName, jury.data, mySubject]);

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
    else if (filter) list = list.filter((r) => r.status === filter);
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((r) =>
        [r.code, r.name, r.phone, r.email].join(" ").toLowerCase().includes(q),
      );
    }
    return list;
  }, [rows, query, filter]);

  return (
    <div>
      <AdminParticipantsView
        participants={filtered}
        selectedId={selectedId}
        onSelect={setSelectedId}
        query={query}
        onQueryChange={setQuery}
        loading={participants.isLoading}
        activeStatus={activeStatus}
        statusCounts={statusCounts}
        onFilterStatus={(st) =>
          navigate({
            to: "/admin/events/$eventSlug/participants",
            params: { eventSlug },
            search: st ? { filter: st } : {},
          })
        }
        filterLabel={filter && !activeStatus ? (FILTER_LABELS[filter] ?? filter) : undefined}
        onClearFilter={() =>
          navigate({
            to: "/admin/events/$eventSlug/participants",
            params: { eventSlug },
            search: {},
          })
        }
        showScore={showScore}
        updating={update.isPending}
        onStatusChange={(id, status: RegistrationStatus) => {
          if (status === "cancelled_by_admin") {
            setCancellationId(id);
            setCancellationReason("");
          } else if (status === "cancelled_by_participant") {
            return;
          } else {
            update.mutate({ id, input: { status } }, { onError });
          }
        }}
        onToggleAttended={(id, attended) =>
          update.mutate({ id, input: { attended } }, { onError })
        }
        onScore={(id) => {
          const p = (participants.data ?? []).find(
            (x) => x.registration.id === id,
          );
          setScoringId(id);
          setScoringLabel(p ? displayName(p) : undefined);
        }}
        onOpenJury={() =>
          navigate({
            to: "/admin/events/$eventSlug/jury",
            params: { eventSlug },
          })
        }
        onExport={() =>
          navigate({
            to: "/admin/events/$eventSlug/exports",
            params: { eventSlug },
          })
        }
      />

      {showScore && (
        <ScoreParticipantSheet
          registrationId={scoringId}
          participantLabel={scoringLabel}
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
            <DialogTitle>Откажи регистрацията</DialogTitle>
            <DialogDescription>
              При отказ от администратор участникът няма да може да се
              регистрира повторно за това състезание. Причината не е задължителна.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="admin-cancellation-reason">Причина (незадължително)</Label>
            <Textarea
              id="admin-cancellation-reason"
              value={cancellationReason}
              maxLength={1000}
              onChange={(event) => setCancellationReason(event.target.value)}
              placeholder="Въведете причина…"
              disabled={cancel.isPending}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancellationId(null)}
              disabled={cancel.isPending}
            >
              Назад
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
                      setCancellationId(null);
                      setCancellationReason("");
                      toast.success("Регистрацията е отказана");
                    },
                    onError,
                  },
                );
              }}
              disabled={cancel.isPending}
            >
              {cancel.isPending ? "Отказване…" : "Откажи регистрацията"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
