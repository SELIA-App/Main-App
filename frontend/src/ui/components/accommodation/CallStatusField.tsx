import type { CallStatus } from "@/core/entities/accommodation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { CALL_STATUS_LABELS, CALL_STATUS_TONE } from "./labels";

const CALL_STATUSES: CallStatus[] = ["not_called", "call_again", "called"];

/** Whose call the edit sheet shows: the desks' (Accommodation) or Logistics' own. */
export type CallModule = "accommodation" | "logistics";

const CALL_FIELD_LABELS: Record<CallModule, string> = {
  accommodation: "Обаждане (настаняване)",
  logistics: "Обаждане (логистика)",
};

function CallStatusLabel({ status }: { status: CallStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${CALL_STATUS_TONE[status]}`}
      />
      {CALL_STATUS_LABELS[status]}
    </span>
  );
}

/**
 * The other module's call in the edit sheet (Logistics' on the accommodation
 * screens, the desks' on the logistics ones): words only, never changed there.
 */
export function CallStatusReadOnly({
  module,
  status,
}: {
  module: CallModule;
  status: CallStatus;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
      <span className="text-sm font-medium">{CALL_FIELD_LABELS[module]}</span>
      <span className="text-sm">{CALL_STATUS_LABELS[status]}</span>
    </div>
  );
}

/**
 * The call status in the edit sheet: a dropdown of the three states, each with
 * the colour of the round toggle. It only holds the sheet's draft; „Запази“
 * writes it and „Отказ“ drops it.
 */
export function CallStatusField({
  module,
  value,
  onChange,
  disabled,
}: {
  module: CallModule;
  value: CallStatus;
  onChange: (value: CallStatus) => void;
  disabled: boolean;
}) {
  const label = CALL_FIELD_LABELS[module];
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
      <span className="text-sm font-medium">{label}</span>
      <Select
        value={value}
        onValueChange={(v) => onChange(v as CallStatus)}
        disabled={disabled}
      >
        <SelectTrigger className="w-72 max-w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CALL_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              <CallStatusLabel status={status} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
