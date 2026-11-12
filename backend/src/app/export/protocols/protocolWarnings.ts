import { ExportEventNotFoundError } from "../../registration/exportParticipantsFn";
import {
  createProtocolDataSource,
  type ProtocolDataDependencies,
} from "./loadProtocolData";
import type { ProtocolScopeRef, ScopeProtocolData } from "./protocolData";

/** What the export dialog tells about one category + age group before exporting. */
export interface ProtocolScopeWarnings extends ProtocolScopeRef {
  categoryName: string;
  subcategoryName: string | null;
  /** Ranked, pending and absent together; 0 disables the scope („Няма участници“). */
  participantCount: number;
  /** „В очакване“: on „Публичен“ and „Общ“ by their current total, without a place. */
  pendingCount: number;
  /** Jurors' drafts (juror + participant) left out of the „Жури“ sheets. */
  unfinishedDraftCount: number;
  /** No current phase while a Top-N-only phase applies: the qualification is not applied. */
  noCurrentPhaseWithTopN: boolean;
}

/** Pure: the warnings of one scope's data. */
export function warningsOf(data: ScopeProtocolData): ProtocolScopeWarnings {
  return {
    categoryId: data.scope.categoryId,
    subcategoryId: data.scope.subcategoryId,
    categoryName: data.scope.categoryName,
    subcategoryName: data.scope.subcategoryName,
    participantCount: data.ranked.length + data.pending.length + data.absent.length,
    pendingCount: data.pending.length,
    unfinishedDraftCount: data.unfinishedDraftCount,
    noCurrentPhaseWithTopN: data.topNWithoutCurrentPhase,
  };
}

/**
 * Use-case: every category + age group of the event the export offers — a
 * category directly when it is a group category or has no age groups, else
 * each of its age groups — with its warnings.
 */
export async function getProtocolWarningsFn(
  payload: { eventId: string },
  deps: ProtocolDataDependencies,
): Promise<ProtocolScopeWarnings[]> {
  if (!(await deps.eventRepository.get(payload.eventId))) {
    throw new ExportEventNotFoundError(`Състезанието не е намерено: ${payload.eventId}`);
  }
  const source = createProtocolDataSource(payload.eventId, deps);
  const result: ProtocolScopeWarnings[] = [];
  for (const category of await deps.categoryRepository.listByEvent(payload.eventId)) {
    const subcategories = category.isGroup
      ? []
      : await deps.subcategoryRepository.listByCategory(category.id);
    const refs: ProtocolScopeRef[] = subcategories.length
      ? subcategories.map((s) => ({ categoryId: category.id, subcategoryId: s.id }))
      : [{ categoryId: category.id, subcategoryId: null }];
    for (const ref of refs) result.push(warningsOf(await source.load(ref)));
  }
  return result;
}
