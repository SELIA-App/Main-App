import { Ban, Check, PenLine } from "lucide-react";
import { CERTIFICATE_STATUS_LABELS, type CertificateStatus } from "@/core/entities";
import { cn } from "@/lib/utils";

const OPTIONS: {
  value: CertificateStatus;
  /** On a computer, beside the other columns. */
  short: string;
  /** On a phone's card, where there is room for the whole word. */
  long: string;
}[] = [
  { value: "not_written", short: "Не", long: "Не е написан" },
  { value: "written", short: "Написан", long: "Написан" },
  { value: "handwritten", short: "На ръка", long: "На ръка" },
  { value: "not_needed", short: "Без", long: "Без сертификат" },
];

const SELECTED: Record<CertificateStatus, string> = {
  not_written: "bg-background text-foreground shadow-sm",
  written: "bg-[var(--success)] text-white shadow-sm",
  handwritten: "bg-primary text-primary-foreground shadow-sm",
  not_needed: "bg-muted-foreground text-background shadow-sm",
};

/**
 * A certificate's one state, chosen with one tap: not written, written,
 * written by hand, or not needed. `lg` is the phone card's: full width, four
 * big buttons in two rows.
 */
export function CertificateStatusSwitch({
  value,
  onChange,
  label,
  disabled = false,
  size = "sm",
}: {
  value: CertificateStatus;
  onChange: (value: CertificateStatus) => void;
  /** Read out for the whole switch, e.g. whose certificate it is. */
  label: string;
  disabled?: boolean;
  size?: "sm" | "lg";
}) {
  const large = size === "lg";
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "rounded-lg bg-muted p-0.5",
        large ? "grid w-full grid-cols-2 gap-0.5" : "inline-flex gap-0.5",
        disabled && "opacity-60",
      )}
    >
      {OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={CERTIFICATE_STATUS_LABELS[option.value]}
            disabled={disabled}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed",
              large ? "min-h-11 px-2 text-sm" : "h-7 px-2.5 text-xs",
              selected
                ? SELECTED[option.value]
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
            )}
          >
            {option.value === "written" && selected ? (
              <Check className={large ? "size-4" : "size-3.5"} />
            ) : null}
            {option.value === "handwritten" ? (
              <PenLine className={large ? "size-4" : "size-3.5"} />
            ) : null}
            {option.value === "not_needed" ? (
              <Ban className={large ? "size-4" : "size-3.5"} />
            ) : null}
            {large ? option.long : option.short}
          </button>
        );
      })}
    </div>
  );
}
