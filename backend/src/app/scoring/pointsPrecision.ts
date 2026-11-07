/**
 * A jury value has at most one decimal (7, 7.5, 7.3 — not 7.25). It replaced
 * the per-category point step: the step is still stored with the scoring
 * config, but no longer limits what a juror or an organizer enters.
 */
export function hasAtMostOneDecimal(value: number): boolean {
  const tenths = value * 10;
  return Math.abs(tenths - Math.round(tenths)) < 1e-9;
}

export const oneDecimalMessage = (criterionName: string) =>
  `Оценката за „${criterionName}“ може да има най-много един знак след запетаята`;
