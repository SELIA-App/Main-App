import { useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import type { PortalSchedule, ScheduleEntryView } from "@/core/entities";
import { dayTabLabelOf, nearestDayOf, todayInSofia } from "@/lib/scheduleFormat";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Eyebrow, PageTitle } from "@/ui/components/ui/typography";
import { portalDayHeading, portalTimeRange } from "./portal-schedule";

export interface PortalScheduleViewProps {
  eventName: string;
  schedule: PortalSchedule;
  back?: ReactNode;
  /** The day asked for (`?day=`); ignored when the tab has no such day. */
  day?: string;
  /** A day button was pressed. */
  onDayChange?: (date: string) => void;
}

/**
 * The participant's programme, in the registration page's own frame: the same
 * heading, bordered card panel and Portal buttons. Tabs only when the API
 * returns more than one, and one day at a time: the day asked for, else the one
 * nearest today (`nearestDayOf`). The day buttons name the day, there is no
 * separate heading.
 */
export function PortalScheduleView({
  eventName,
  schedule,
  back,
  day: askedDay,
  onDayChange,
}: PortalScheduleViewProps) {
  const [selected, setSelected] = useState(0);
  const tab = schedule.tabs[Math.min(selected, schedule.tabs.length - 1)];
  const days = tab?.days ?? [];
  const dates = days.map((d) => d.date);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const wanted = askedDay ?? picked;
  const active =
    wanted && dates.includes(wanted) ? wanted : nearestDayOf(dates, todayInSofia());
  const day = days.find((d) => d.date === active);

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
            className="space-y-6"
          >
            {!day ? (
              <div className="space-y-1">
                <p className="text-xl font-extrabold tracking-tight">Програмата предстои</p>
                <p className="text-sm text-muted-foreground">
                  Ще я видите тук, когато организаторите я обявят.
                </p>
              </div>
            ) : (
              <>
                <div role="tablist" aria-label="Дни" className="flex flex-wrap gap-2">
                  {days.map((item) => (
                    <Button
                      key={item.date}
                      type="button"
                      role="tab"
                      aria-selected={item.date === day.date}
                      variant={item.date === day.date ? "default" : "outline"}
                      className="h-auto min-h-11 flex-col gap-0 py-1.5 leading-tight"
                      onClick={() => {
                        setPicked(item.date);
                        onDayChange?.(item.date);
                      }}
                    >
                      <span>{dayTabLabelOf(item.date, item.label).date}</span>
                      {item.label && (
                        <span className="text-xs font-normal opacity-80">{item.label}</span>
                      )}
                    </Button>
                  ))}
                </div>
                <section aria-label={portalDayHeading(day)}>
                  <ul className="divide-y">
                    {day.entries.map((entry) => (
                      <PortalEntry key={entry.id} entry={entry} />
                    ))}
                  </ul>
                </section>
              </>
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
