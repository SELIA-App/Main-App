import { useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import { canScore, useMe } from "@/application/me";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import { useJuryAssignments } from "@/application/scoringAdmin";
import {
  PARTICIPATION_ROLE_LABELS,
  type EventParticipant,
  type RegistrationStatus,
} from "@/core/entities";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";
import { ExportParticipantsDialog } from "@/ui/components/admin/ExportParticipantsDialog";

import {
  AdminParticipantsView,
  type AdminParticipant,
  type ScoreState,
} from "@/ui/pages/admin/views/AdminParticipantsView";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

function displayName(p: EventParticipant): string {
  return (
    p.participant?.name ?? p.participant?.username ?? p.registration.logtoSubject
  );
}

/** Labels for the drilldown filter arriving from the Overview KPIs. */
const FILTER_LABELS: Record<string, string> = {
  confirmed: "Confirmed",
  waitlisted: "Pending admission",
  cancelled: "Cancelled",
  attended: "Checked in",
};

export function ParticipantsPage() {
  const { eventId, eventSlug } = useScopedEvent();
  const navigate = useNavigate();
  const { filter } = useSearch({ strict: false }) as { filter?: string };
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const jury = useJuryAssignments(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const me = useMe();
  const showScore = canScore(me.data);
  const mySubject = me.data?.subject;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [scoringLabel, setScoringLabel] = useState<string>();
  const [exportOpen, setExportOpen] = useState(false);


  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Update failed");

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
      scoreState: scoreStateFor(p.registration),
    }));
  }, [participants.data, categoryName, jury.data, mySubject]);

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
        filterLabel={filter ? (FILTER_LABELS[filter] ?? filter) : undefined}
        onClearFilter={() =>
          navigate({
            to: "/admin/events/$eventSlug/participants",
            params: { eventSlug },
            search: {},
          })
        }
        showScore={showScore}
        updating={update.isPending}
        onStatusChange={(id, status: RegistrationStatus) =>
          update.mutate({ id, input: { status } }, { onError })
        }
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
        onExport={() => setExportOpen(true)}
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

      {eventId && (
        <ExportParticipantsDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          eventId={eventId}
          eventSlug={eventSlug}
          categories={categories.data ?? []}
          participants={participants.data ?? []}
        />
      )}
    </div>
  );
}

