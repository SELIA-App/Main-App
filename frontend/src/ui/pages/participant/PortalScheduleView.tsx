import { useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import type { PortalSchedule, ScheduleEntryView } from "@/core/entities";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Eyebrow, PageTitle } from "@/ui/components/ui/typography";
import { portalDayHeading, portalTimeRange } from "./portal-schedule";

export interface PortalScheduleViewProps {
  eventName: string;
  schedule: PortalSchedule;
  back?: ReactNode;
}

/**
 * The participant's programme, in the registration page's own frame: the same
 * heading, bordered card panel and Portal buttons. Tabs only when the API
 * returns more than one.
 */
export function PortalScheduleView({ eventName, schedule, back }: PortalScheduleViewProps) {
  const [selected, setSelected] = useState(0);
  const tab = schedule.tabs[Math.min(selected, schedule.tabs.length - 1)];

  return (
    <div className="registration-detail space-y-7">
      {back && <div className="registration-detail-back">{back}</div>}

      <header className="registration-heading space-y-3">
        <Eyebrow>Програма</Eyebrow>
        <PageTitle className="max-w-4xl leading-tight">{eventName}</PageTitle>
      </header>

      <div className="registration-wizard registration-detail-panel rounded-2xl border">
        <div className="min-w-0 space-y-6 bg-card p-4 sm:p-6 lg:p-10">
          {schedule.tabs.length > 1 && (
            <div role="tablist" aria-label="Програма" className="flex flex-wrap gap-2">
              {schedule.tabs.map((item, index) => (
                <Button
                  key={item.key}
                  type="button"
                  role="tab"
                  id={`portal-schedule-tab-${item.key}`}
                  aria-selected={index === selected}
                  aria-controls="portal-schedule-panel"
                  variant={index === selected ? "default" : "outline"}
                  className="min-h-11 whitespace-normal"
                  onClick={() => setSelected(index)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          )}

          <div
            id="portal-schedule-panel"
            role="tabpanel"
            aria-labelledby={tab ? `portal-schedule-tab-${tab.key}` : undefined}
            className="space-y-8"
          >
            {!tab || tab.days.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Все още няма обявени събития в програмата.
              </p>
            ) : (
              tab.days.map((day) => (
                <section key={day.date} aria-labelledby={`portal-day-${day.date}`}>
                  <h2
                    id={`portal-day-${day.date}`}
                    className="mb-4 text-xl font-extrabold tracking-tight first-letter:uppercase"
                  >
                    {portalDayHeading(day)}
                  </h2>
                  <ul className="divide-y">
                    {day.entries.map((entry) => (
                      <PortalEntry key={entry.id} entry={entry} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PortalEntry({ entry }: { entry: ScheduleEntryView }) {
  const withdrawn = entry.withdrawnAt != null;
  return (
    <li className="grid gap-1.5 py-4 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6">
      <div
        className={cn(
          "text-sm font-semibold tabular-nums text-muted-foreground",
          withdrawn && "line-through",
        )}
      >
        {portalTimeRange(entry)}
      </div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className={cn(
              "min-w-0 break-words font-bold",
              withdrawn && "text-muted-foreground line-through",
            )}
          >
            {entry.title}
          </h3>
          {withdrawn && <Badge variant="destructive-outline">отпада</Badge>}
          {entry.mark === "new" && <Badge variant="success">ново</Badge>}
          {entry.mark === "changed" && <Badge variant="warning">променено</Badge>}
        </div>
        {entry.locationName && (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">{entry.locationName}</span>
          </p>
        )}
        {entry.description && (
          <p
            className={cn(
              "whitespace-pre-line break-words text-sm",
              withdrawn && "text-muted-foreground line-through",
            )}
          >
            {entry.description}
          </p>
        )}
        {entry.links.length > 0 && (
          <ul className="space-y-1">
            {entry.links.map((link) => (
              <li key={link} className="min-w-0">
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center break-all text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  {link}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
