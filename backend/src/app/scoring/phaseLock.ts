/**
 * While a phase is current, a juror scores (and corrects) only that phase's
 * criteria and the criteria of no phase; every other phase is locked for them.
 * With no current phase nothing is locked. An admin's correction ignores this.
 */
export function splitByPhaseLock<T extends { phaseId: string | null }>(
  criteria: T[],
  currentPhaseId: string | null,
): { editable: T[]; locked: T[] } {
  const editable: T[] = [];
  const locked: T[] = [];
  for (const criterion of criteria) {
    const open =
      currentPhaseId === null ||
      criterion.phaseId === null ||
      criterion.phaseId === currentPhaseId;
    (open ? editable : locked).push(criterion);
  }
  return { editable, locked };
}
