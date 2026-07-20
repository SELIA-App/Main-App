import { useCategories } from "@/application/events";
import { useEventParticipants } from "@/application/registrations";
import { useJuryAssignments, useScoringConfigs } from "@/application/scoringAdmin";
import { formatDateTime } from "@/lib/datetime";
import {
  AdminOverviewView,
  type ChecklistItem,
  type OverviewStat,
} from "@/ui/pages/admin/views/AdminOverviewView";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventOverviewPage() {
  const { eventId, event } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const scoring = useScoringConfigs(eventId || undefined);
  const jury = useJuryAssignments(eventId || undefined);

  const rows = participants.data ?? [];
  const confirmed = rows.filter((p) => p.registration.status === "confirmed").length;
  const waitlisted = rows.filter((p) => p.registration.status === "waitlisted").length;
  const attended = rows.filter((p) => p.registration.attended).length;
  const dash = participants.isLoading ? "…" : undefined;

  const stats: OverviewStat[] = [
    { key: "regs", label: "Registrations", value: dash ?? rows.length },
    { key: "confirmed", label: "Confirmed", value: dash ?? confirmed, tone: "success" },
    {
      key: "pending",
      label: "Pending admission",
      value: dash ?? waitlisted,
      tone: "warning",
      hint: waitlisted > 0 ? "Review →" : undefined,
    },
    { key: "checkedin", label: "Checked in", value: dash ?? attended },
  ];

  const checklist: ChecklistItem[] = [
    { label: "Categories configured", done: (categories.data?.length ?? 0) > 0 },
    { label: "Scoring criteria set", done: (scoring.data?.length ?? 0) > 0 },
    { label: "Jury assigned", done: (jury.data?.length ?? 0) > 0 },
    { label: "Registration opened", done: event?.status === "open" },
  ];

  const activity = [...rows]
    .sort((a, b) =>
      b.registration.createdAt.localeCompare(a.registration.createdAt),
    )
    .slice(0, 5)
    .map((p) => ({
      text: `${
        p.participant?.name ?? p.participant?.username ?? p.registration.code
      } · registered`,
      when: formatDateTime(p.registration.createdAt),
    }));

  return (
    <AdminOverviewView stats={stats} checklist={checklist} activity={activity} />
  );
}
