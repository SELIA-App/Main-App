/**
 * While a phase is current, a juror scores (and corrects) only that phase's
 * criteria and the criteria of no phase that are theirs then; every other
 * phase is locked for them. With no current phase nothing is locked. An
 * admin's correction ignores this.
 */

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

/**
 * The criteria a juror judges under their assignments in one scope, split into
 * the ones open now and the locked ones, each locked one with the phase that
 * keeps it closed and whether that phase is still to come.
 *
 * Assigned for all phases, a juror gets every criterion. Assigned for some
 * phases only, they get those phases' criteria and the criteria of no phase;
 * a criterion of no phase is theirs within their own phase, so it is open only
 * while one of their phases is current, still to come before it and closed
 * after it. With no current phase nothing is locked.
 */
export function jurorCriteria<T extends { id: string; phaseId: string | null }>(
  criteria: T[],
  /** The phases of the juror's assignments here; null: all phases. */
  assignedPhaseIds: (string | null)[],
  currentPhaseId: string | null,
  phases: { id: string; order: number }[],
): {
  editable: T[];
  locked: { criterion: T; phaseId: string | null; upcoming: boolean }[];
} {
  const allPhases = assignedPhaseIds.some((id) => id === null);
  const assigned = new Set(assignedPhaseIds.filter((id): id is string => id !== null));
  const mine = allPhases
    ? criteria
    : criteria.filter((c) => c.phaseId === null || assigned.has(c.phaseId));
  const order = new Map(phases.map((phase) => [phase.id, phase.order]));
  const currentOrder = currentPhaseId ? order.get(currentPhaseId) : undefined;
  // For a criterion of no phase and a juror of some phases: the phase of theirs
  // that opens it next (else the last one that did).
  const ownPhase = (() => {
    if (allPhases || !currentPhaseId || assigned.has(currentPhaseId)) return null;
    const ranked = [...assigned]
      .filter((id) => order.has(id))
      .sort((a, b) => order.get(a)! - order.get(b)!);
    const next =
      currentOrder === undefined
        ? undefined
        : ranked.find((id) => order.get(id)! > currentOrder);
    return next ?? ranked.at(-1) ?? [...assigned][0] ?? null;
  })();

  const editable: T[] = [];
  const locked: { criterion: T; phaseId: string | null; upcoming: boolean }[] = [];
  for (const criterion of mine) {
    const phaseId =
      criterion.phaseId ?? (allPhases || !currentPhaseId ? null : ownPhase);
    const open =
      currentPhaseId === null ||
      (criterion.phaseId === null
        ? allPhases || assigned.has(currentPhaseId)
        : criterion.phaseId === currentPhaseId);
    if (open) {
      editable.push(criterion);
    } else {
      locked.push({
        criterion,
        phaseId,
        upcoming: isUpcomingPhase(phaseId, currentPhaseId, phases),
      });
    }
  }
  return { editable, locked };
}
