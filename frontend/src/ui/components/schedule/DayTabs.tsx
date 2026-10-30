import { dayTabLabelOf } from "@/lib/scheduleFormat";
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { Tabs } from "@/ui/components/ui/tabs";

function DayTab({ date, label }: { date: string; label: string | null }) {
  const text = dayTabLabelOf(date, label);
  return (
    <ModuleTabsTrigger value={date} className="h-auto min-h-9 flex-col justify-center gap-0 py-1 leading-tight">
      <span>{text.date}</span>
      {text.day ? <span className="text-xs font-normal opacity-80">{text.day}</span> : null}
    </ModuleTabsTrigger>
  );
}

/** One tab per day, even a single one: the tab is what names the day. */
export function DayTabs({
  days,
  value,
  onValueChange,
}: {
  days: { date: string; label: string | null }[];
  value: string;
  onValueChange: (date: string) => void;
}) {
  if (days.length === 0) return null;
  return (
    <Tabs value={value} onValueChange={onValueChange}>
      {/* The list's own fixed height would clip two-line tabs; all tabs share the tallest's height. */}
      <ModuleTabsList
        aria-label="Дни"
        className="items-stretch group-data-[orientation=horizontal]/tabs:h-auto"
      >
        {days.map((day) => (
          <DayTab key={day.date} date={day.date} label={day.label} />
        ))}
      </ModuleTabsList>
    </Tabs>
  );
}
