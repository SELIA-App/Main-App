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

/**
 * A locked criterion's phase comes after the current one: not open yet, rather
 * than closed. False for a phase before it, or when either is unknown.
 */
export function isUpcomingPhase(
  phaseId: string | null,
  currentPhaseId: string | null,
  phases: { id: string; order: number }[],
): boolean {
  if (!phaseId || !currentPhaseId) return false;
  const order = new Map(phases.map((phase) => [phase.id, phase.order]));
  const own = order.get(phaseId);
  const current = order.get(currentPhaseId);
  return own !== undefined && current !== undefined && own > current;
}
