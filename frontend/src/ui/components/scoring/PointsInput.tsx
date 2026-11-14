import { useRef } from "react";
import { Input } from "@/ui/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A criterion's points, 0…`max` with at most one decimal. What is typed stays as typed; a value that cannot be
 * saved is shown in red with `error`, the reason, under the field.
 */
export function PointsInput({
  max,
  value,
  onChange,
  error,
  className,
  ...props
}: {
  max: number;
  value: string;
  onChange: (value: string) => void;
  /** Why the value cannot be saved; null when it can. */
  error?: string | null;
  className?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
}) {
  const errorId = props.id ? `${props.id}-error` : undefined;
  // Entering the field selects what is in it, so typing replaces it; the
  // click that focused it would otherwise drop the selection on mouse up.
  const justFocused = useRef(false);
  return (
    <Input
      {...props}
      type="number"
      inputMode="decimal"
      className={cn(error && "text-destructive", className)}
      min={0}
      max={max}
      step={0.1}
      value={value}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      // An exponent or a plus sign would leave the field silently empty.
      onKeyDown={(e) => {
        if (["e", "E", "+"].includes(e.key)) e.preventDefault();
      }}
      onFocus={(e) => {
        justFocused.current = true;
        e.currentTarget.select();
      }}
      onMouseUp={(e) => {
        if (justFocused.current) e.preventDefault();
        justFocused.current = false;
      }}
      onBlur={() => {
        justFocused.current = false;
      }}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** The reason under a points field, linked to it by `aria-describedby`. */
export function PointsError({ id, error }: { id: string; error: string | null }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
      {error}
    </p>
  );
}
