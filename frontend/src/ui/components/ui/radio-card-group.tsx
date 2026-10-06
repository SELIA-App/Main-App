import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

export interface RadioCardOption {
  value: string;
  label: string;
  description?: string;
  icon?: ComponentType<{ className?: string }>;
}

export function RadioCardGroup({
  options,
  value,
  onChange,
  name,
  className,
  disabled,
}: {
  options: RadioCardOption[];
  value: string;
  onChange: (value: string) => void;
  name?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" className={cn("grid gap-3 sm:grid-cols-2", className)}>
      {options.map((opt) => {
        const selected = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-state={selected ? "checked" : "unchecked"}
            name={name}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex items-start gap-3 rounded-lg border bg-card p-4 text-left transition-colors",
              "hover:border-ring/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-input",
              selected ? "border-primary ring-1 ring-primary" : "border-input",
            )}
          >
            {Icon ? (
              <Icon
                className={cn(
                  "mt-0.5 size-5 shrink-0",
                  selected ? "text-primary" : "text-muted-foreground",
                )}
              />
            ) : null}
            <span className="min-w-0">
              <span className="block font-bold">{opt.label}</span>
              {opt.description ? (
                <span className="mt-1 block text-sm text-muted-foreground">
                  {opt.description}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
