import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useCategories } from "@/application/events";
import { useEventParticipants } from "@/application/registrations";
import { useJuryAssignments } from "@/application/scoringAdmin";
import { formatDateTime } from "@/lib/datetime";
import { ExportParticipantsDialog } from "@/ui/components/admin/ExportParticipantsDialog";
import {
  AdminOverviewView,
  type ChecklistItem,
  type OverviewStat,
} from "@/ui/pages/admin/views/AdminOverviewView";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";


/** Each KPI drills into the Participants roster, pre-filtered to match. */
const STAT_FILTER: Record<string, string | undefined> = {
  regs: undefined,
  confirmed: "confirmed",
  pending: "waitlisted",
  checkedin: "attended",
};

export function EventOverviewPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const navigate = useNavigate();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const jury = useJuryAssignments(eventId || undefined);
  const [exportOpen, setExportOpen] = useState(false);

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
    {
      key: "categories",
      label: "Categories configured",
      done: (categories.data?.length ?? 0) > 0,
    },
    {
      key: "scoring",
      label: "Scoring criteria set",
      // A category is "scored" when it has a scoreTemplate with criteria — the
      // same source the Scoring tab lists under "Criteria".
      done: (categories.data ?? []).some(
        (c) => (c.scoreTemplate?.criteria?.length ?? 0) > 0,
      ),
    },
    { key: "jury", label: "Jury assigned", done: (jury.data?.length ?? 0) > 0 },
    {
      key: "registration",
      label: "Registration opened",
      done: event?.status === "open",
    },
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
    <>
      <AdminOverviewView
        stats={stats}
        checklist={checklist}
        activity={activity}
        onExport={() => setExportOpen(true)}
        onSelectStat={(key) =>
          navigate({
            to: "/admin/events/$eventSlug/participants",
            params: { eventSlug },
            search: { filter: STAT_FILTER[key] },
          })
        }
        onSetup={(key) => {
          switch (key) {
            case "categories":
              navigate({
                to: "/admin/events/$eventSlug/categories",
                params: { eventSlug },
              });
              break;
            case "scoring":
              navigate({
                to: "/admin/events/$eventSlug/scoring",
                params: { eventSlug },
              });
              break;
            case "jury":
              navigate({
                to: "/admin/events/$eventSlug/jury",
                params: { eventSlug },
              });
              break;
            case "registration":
              navigate({
                to: "/admin/events/$eventSlug/settings",
                params: { eventSlug },
              });
              break;
          }
        }}
      />

      {eventId && (
        <ExportParticipantsDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          eventId={eventId}
          eventSlug={eventSlug}
          eventName={event?.name}
          categories={categories.data ?? []}
          participants={participants.data ?? []}
        />
      )}
    </>
  );
}
