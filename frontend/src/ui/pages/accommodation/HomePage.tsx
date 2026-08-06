import { useOperationalEvent } from "@/application/useOperationalEvent";
import { useOperationalParticipants } from "@/application/accommodation";
import { KpiChips } from "@/ui/components/accommodation/KpiChips";
import { PageTitle } from "@/ui/components/ui/typography";

/** `Начало` — the module landing, with the day's headline counts. */
export function HomePage() {
  const { eventId, event } = useOperationalEvent();
  const view = useOperationalParticipants(eventId);
  const t = view.data?.totals;

  return (
    <div>
      <PageTitle>{event?.name ?? "Настаняване"}</PageTitle>
      {t ? (
        <div className="mt-4">
          <KpiChips
            chips={[
              { count: t.total, label: "участници" },
              { count: t.arrived, label: "регистрирани", tone: "bg-success/15 text-success" },
              { count: t.boarded, label: "качили се", tone: "bg-warning/15 text-warning" },
              { count: t.notComing, label: "няма да дойдат", tone: "bg-destructive/15 text-destructive" },
              { count: t.needAccommodation, label: "с настаняване" },
              { count: t.organisedTransport, label: "пътуват" },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}
