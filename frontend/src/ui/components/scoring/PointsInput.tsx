import { Input } from "@/ui/components/ui/input";
import { clampPoints, snapPoints } from "@/ui/lib/scoringBoard";

/**
 * A criterion's points: only 0…`max`, on the `step` grid. A value typed
 * beyond either end becomes that end at once; leaving the field puts it on
 * the grid with one decimal. Signs and exponents cannot be typed.
 */
export function PointsInput({
  max,
  step,
  value,
  onChange,
  className,
  ...props
}: {
  max: number;
  step: number;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
}) {
  return (
    <Input
      {...props}
      type="number"
      inputMode="decimal"
      className={className}
      min={0}
      max={max}
      step={step}
      value={value}
      onKeyDown={(e) => {
        if (["e", "E", "+", "-"].includes(e.key)) e.preventDefault();
      }}
      onChange={(e) => onChange(clampPoints(e.target.value, max))}
      onBlur={(e) => onChange(snapPoints(e.target.value, max, step))}
    />
  );
}
