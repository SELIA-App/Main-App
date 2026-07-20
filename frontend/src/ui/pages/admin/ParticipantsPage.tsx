import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import { canScore, useMe } from "@/application/me";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import {
  PARTICIPATION_ROLE_LABELS,
  type EventParticipant,
  type RegistrationStatus,
} from "@/core/entities";
import { ScoreParticipantSheet } from "@/ui/components/admin/ScoreParticipantSheet";
import {
  AdminParticipantsView,
  type AdminParticipant,
} from "@/ui/pages/admin/views/AdminParticipantsView";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

function displayName(p: EventParticipant): string {
  return (
    p.participant?.name ?? p.participant?.username ?? p.registration.logtoSubject
  );
}

export function ParticipantsPage() {
  const { eventId } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const update = useAdminUpdateRegistration(eventId);
  const me = useMe();
  const showScore = canScore(me.data);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [scoringLabel, setScoringLabel] = useState<string>();

  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : "Update failed");

  const categoryName = useMemo(() => {
    const map = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "—") : "—");
  }, [categories.data]);

  const rows: AdminParticipant[] = useMemo(
    () =>
      (participants.data ?? []).map((p) => ({
        id: p.registration.id,
        code: p.registration.code,
        name: displayName(p),
        email: p.participant?.email ?? "—",
        phone: p.participant?.phone ?? "—",
        category: categoryName(p.registration.categoryId),
        role: PARTICIPATION_ROLE_LABELS[p.registration.participationRole],
        status: p.registration.status,
        attended: p.registration.attended,
        scorable: Boolean(p.registration.categoryId),
      })),
    [participants.data, categoryName],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.code, r.name, r.phone, r.email].join(" ").toLowerCase().includes(q),
    );
  }, [rows, query]);

  return (
    <div>
      <AdminParticipantsView
        participants={filtered}
        selectedId={selectedId}
        onSelect={setSelectedId}
        query={query}
        onQueryChange={setQuery}
        loading={participants.isLoading}
        showScore={showScore}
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
    </div>
  );
}
