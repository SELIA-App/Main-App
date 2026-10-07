import { useNavigate } from "@tanstack/react-router";
import { useCategories } from "@/application/events";
import { useEventParticipants } from "@/application/registrations";
import { useJuryAssignments } from "@/application/scoringAdmin";
import { isCancelledRegistrationStatus } from "@/core/entities";
import { formatDateTime } from "@/lib/datetime";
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
  // Both cancelled statuses (by the participant or by an administrator).
  cancelled: "cancelled",
};

export function EventOverviewPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const navigate = useNavigate();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const jury = useJuryAssignments(eventId || undefined);

  const rows = participants.data ?? [];
  const confirmed = rows.filter((p) => p.registration.status === "confirmed").length;
  const waitlisted = rows.filter((p) => p.registration.status === "waitlisted").length;
  const attended = rows.filter((p) => p.registration.attended).length;
  const cancelled = rows.filter((p) =>
    isCancelledRegistrationStatus(p.registration.status),
  ).length;
  const dash = participants.isLoading ? "…" : undefined;

  const stats: OverviewStat[] = [
    { key: "regs", label: "Регистрации", value: dash ?? rows.length },
    { key: "confirmed", label: "Потвърдени", value: dash ?? confirmed, tone: "success" },
    {
      key: "pending",
      label: "В изчакване",
      value: dash ?? waitlisted,
      tone: "warning",
      hint: waitlisted > 0 ? "Преглед →" : undefined,
    },
    { key: "checkedin", label: "Присъстващи", value: dash ?? attended },
    {
      key: "cancelled",
      label: "Отказани",
      value: dash ?? cancelled,
      tone: cancelled > 0 ? "destructive" : "default",
    },
  ];

  const checklist: ChecklistItem[] = [
    {
      key: "categories",
      label: "Настроени категории",
      done: (categories.data?.length ?? 0) > 0,
    },
    {
      key: "scoring",
      label: "Зададени критерии за оценяване",
      // A category is "scored" when it has a scoreTemplate with criteria — the
      // same source the Scoring tab lists under "Criteria".
      done: (categories.data ?? []).some(
        (c) => (c.scoreTemplate?.criteria?.length ?? 0) > 0,
      ),
    },
    { key: "jury", label: "Разпределено жури", done: (jury.data?.length ?? 0) > 0 },
    {
      key: "registration",
      label: "Регистрацията е отворена",
      done: event?.status === "open",
    },
  ];

  const activity = [...rows]
    .sort((a, b) =>
      b.registration.createdAt.localeCompare(a.registration.createdAt),
    )
    .slice(0, 5)
    .map((p) => ({
      code: p.registration.code,
      text: `${
        p.participant?.name ?? p.participant?.id ?? p.registration.id
      } · регистрация`,
      when: formatDateTime(p.registration.createdAt),
    }));

  return (
    <>
      <AdminOverviewView
        stats={stats}
        checklist={checklist}
        activity={activity}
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
    </>
  );
}
