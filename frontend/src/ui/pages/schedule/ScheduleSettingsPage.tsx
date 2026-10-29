import { useSchedule, useUpdateSchedule } from "@/application/schedule";
import { useOperationalEvent } from "@/application/useOperationalEvent";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { EmptyState } from "@/ui/components/ui/empty-state";
import { Skeleton } from "@/ui/components/ui/skeleton";

function Setting({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-card p-4">
      <Checkbox
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <span className="min-w-0 space-y-1">
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

/** The Schedule's two shared switches: visibility and the timeline lock. */
export function ScheduleSettingsPage() {
  const { eventId, isLoading: eventLoading } = useOperationalEvent();
  const schedule = useSchedule(eventId || undefined);
  const update = useUpdateSchedule(eventId);

  if (eventLoading || schedule.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!eventId || !schedule.data) {
    return <EmptyState title="Настройките не могат да се заредят" />;
  }
  const { visible, timelineLocked, canEdit } = schedule.data;
  const disabled = !canEdit || update.isPending;

  return (
    <>
      <PageHeader title="Настройки" description="Важат за цялата програма на събитието." />
      <div className="space-y-3">
        <Setting
          label="Програмата е видима"
          description="Когато е изключено, Порталът и журито не виждат нищо от програмата. Екипът я вижда винаги."
          checked={visible}
          disabled={disabled}
          onChange={(value) => update.mutate({ visible: value })}
        />
        <Setting
          label="Заключена времева линия"
          description="Когато е включено, записите не могат да се местят с влачене във времевата линия. Редакцията през формата остава възможна."
          checked={timelineLocked}
          disabled={disabled}
          onChange={(value) => update.mutate({ timelineLocked: value })}
        />
        {!canEdit ? (
          <p className="text-sm text-muted-foreground">
            Нямате право да променяте настройките.
          </p>
        ) : null}
      </div>
    </>
  );
}
