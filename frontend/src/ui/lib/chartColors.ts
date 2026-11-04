/** The neutral fill for "not specified" buckets — never a categorical hue. */
export const UNKNOWN_SLICE_COLOR = "var(--muted-foreground)";

export type PieSlice = { label: string; value: number; color: string };

/** The categorical slots (`--series-n` in index.css), in their fixed order. */
export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--series-${i + 1})`);
/** Diet keeps its meaning in colour: meat reddish, vegetarian green. */
export const MEAT_COLOR = "var(--series-8)";
export const VEGETARIAN_COLOR = "var(--series-6)";

/**
 * Accommodation keeps its meaning in colour: still to be placed red, own
 * accommodation brown. Hotels then take the slots that are neither red nor
 * near it (orange, magenta), so no hotel is mistaken for either.
 */
export const UNPLACED_COLOR = "var(--series-8)";
export const OWN_ACCOMMODATION_COLOR = "var(--series-brown)";
export const HOTEL_COLORS = [0, 2, 3, 5, 6].map((slot) => SERIES[slot]!);

/** The fill of the parts folded together past the eighth slot. */
const OTHER_SLICE_COLOR = "var(--border)";

/**
 * Colours parts in the fixed slot order by their position, so a part keeps its
 * colour whatever the counts. Parts marked `unknown` (no answer) get the
 * neutral fill; past eight coloured parts the rest fold into „Други“.
 */
export function colorize(
  items: { label: string; value: number; unknown?: boolean; color?: string }[],
): PieSlice[] {
  const known = items.filter((item) => !item.unknown);
  const unknown = items.filter((item) => item.unknown);
  const folds = known.length > SERIES.length;
  const kept = folds ? known.slice(0, SERIES.length - 1) : known;
  const slices = kept.map((item, i) => ({
    label: item.label,
    value: item.value,
    color: item.color ?? SERIES[i]!,
  }));
  if (folds) {
    slices.push({
      label: "Други",
      value: known.slice(kept.length).reduce((n, item) => n + item.value, 0),
      color: OTHER_SLICE_COLOR,
    });
  }
  return [
    ...slices,
    ...unknown.map((item) => ({
      label: item.label,
      value: item.value,
      color: item.color ?? UNKNOWN_SLICE_COLOR,
    })),
  ];
}

/**
 * One-hue ordinal ramps (`--ramp-<hue>-n`, light→dark) for ordered parts such
 * as T-shirt sizes; step `i` of `count` spreads over the six steps.
 */
export function rampColor(hue: "blue" | "red", i: number, count: number): string {
  const step = count <= 1 ? 3 : Math.round(1 + (i * 5) / (count - 1));
  return `var(--ramp-${hue}-${step})`;
}
