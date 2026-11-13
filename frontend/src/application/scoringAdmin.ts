import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateJuryAssignmentInput,
  CreatePhaseInput,
  ImportAutomaticScoresInput,
  ImportJurorsInput,
  JurorImportRow,
  NewAccountInput,
  TurnInCategoryInput,
  CategoryGroupingInput,
  ScoreCriterion,
  UpdatePhaseInput,
  UpsertScoringConfigInput,
} from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

// ---- Judge directory ----

export function useJudges(enabled = true) {
  return useQuery({
    queryKey: qk.judges,
    queryFn: () => gateways.scoringAdmin.listJudges(),
    enabled,
  });
}

/** A new juror's account; errors are shown by the dialog. */
export function useCreateJudge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewAccountInput) => gateways.scoringAdmin.createJudge(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.judges }),
  });
}

/** What each row of a juror CSV would do; nothing is changed. */
export function usePreviewJurorImport() {
  return useMutation({
    mutationFn: (rows: JurorImportRow[]) => gateways.scoringAdmin.previewJurorImport(rows),
  });
}

/** Many jurors at once; errors are shown by the dialog. */
export function useImportJurors() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImportJurorsInput) => gateways.scoringAdmin.importJurors(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.judges }),
  });
}

// ---- Jury assignments ----

export function useJuryAssignments(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.jury(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listJury(eventId!),
    enabled: Boolean(eventId),
    select: (jury) => jury.assignments,
  });
}

/** Everyone the event's assignments name (the same read as the assignments). */
export function useAssignedJurors(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.jury(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listJury(eventId!),
    enabled: Boolean(eventId),
    select: (jury) => jury.jurors,
  });
}

export function useAssignJury(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assignments: CreateJuryAssignmentInput[]) =>
      gateways.scoringAdmin.assignJury(eventId, assignments),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.jury(eventId) }),
  });
}

export function useRemoveJury(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.scoringAdmin.removeJury(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.jury(eventId) }),
  });
}

// ---- Scoring config ----

export function useScoringConfigs(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.scoringConfigs(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listConfigs(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useUpsertScoringConfig(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsertScoringConfigInput) =>
      gateways.scoringAdmin.upsertConfig(eventId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.scoringConfigs(eventId) }),
  });
}

// ---- Group categories ----

/** Individual or group, the max group size and the forming deadline (Настройка). */
export function useSetCategoryGrouping(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      categoryId,
      input,
    }: {
      categoryId: string;
      input: CategoryGroupingInput;
    }) => gateways.scoringAdmin.setCategoryGrouping(eventId, categoryId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
      return qc.invalidateQueries({ queryKey: qk.categories(eventId) });
    },
  });
}

// ---- Criteria ----

export function useSetCategoryCriteria(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      categoryId,
      criteria,
    }: {
      categoryId: string;
      criteria: ScoreCriterion[];
    }) => gateways.scoringAdmin.setCriteria(eventId, categoryId, criteria),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.categories(eventId) }),
  });
}

// ---- Phases ----

export function usePhases(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.phases(eventId ?? ""),
    queryFn: () => gateways.scoringAdmin.listPhases(eventId!),
    enabled: Boolean(eventId),
  });
}

export function useCreatePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePhaseInput) =>
      gateways.scoringAdmin.createPhase(eventId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
  });
}

export function useUpdatePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdatePhaseInput }) =>
      gateways.scoringAdmin.updatePhase(vars.id, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
  });
}

export function useDeletePhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.scoringAdmin.deletePhase(id),
    // Deleting the current phase clears the event's currentPhaseId (FK set null).
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.phases(eventId) }),
        qc.invalidateQueries({ queryKey: qk.events }),
      ]),
  });
}

/** The scoring Setup page's current-phase select (`scoring:admin`). */
export function useSetCurrentPhase(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (phaseId: string | null) =>
      gateways.scoringAdmin.setCurrentPhase(eventId, phaseId),
    // The Setup page resolves its event from the admin event-list cache.
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.events }),
  });
}

/** Copy another event's scoring setup into this one. */
export function useCopyScoringSetup(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourceEventId: string) =>
      gateways.scoringAdmin.copyFrom(eventId, sourceEventId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.phases(eventId) });
      qc.invalidateQueries({ queryKey: qk.scoringConfigs(eventId) });
      qc.invalidateQueries({ queryKey: qk.categories(eventId) });
    },
  });
}

// ---- Participant groups ----

export function useParticipantGroups(
  eventId: string | undefined,
  categoryId: string | undefined,
) {
  return useQuery({
    queryKey: qk.participantGroups(eventId ?? "", categoryId ?? ""),
    queryFn: () => gateways.scoringAdmin.listGroups(eventId!, categoryId!),
    enabled: Boolean(eventId) && Boolean(categoryId),
  });
}

export function useCreateParticipantGroup(eventId: string, categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      gateways.scoringAdmin.createGroup(eventId, categoryId, name),
    onSuccess: () =>
      qc.invalidateQueries({
        queryKey: qk.participantGroups(eventId, categoryId),
      }),
  });
}

export function useDeleteParticipantGroup(eventId: string, categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gateways.scoringAdmin.deleteGroup(id),
    onSuccess: () =>
      qc.invalidateQueries({
        queryKey: qk.participantGroups(eventId, categoryId),
      }),
  });
}

export function useAssignParticipantGroup(eventId: string, categoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; groupId: string | null }) =>
      gateways.scoringAdmin.assignGroup(
        vars.registrationId,
        vars.groupId,
        // Clearing names the category, since the person may be in several groups.
        vars.groupId === null ? categoryId : undefined,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: qk.participantGroups(eventId, categoryId),
      });
      // In a group category scores and turn-in follow membership.
      void qc.invalidateQueries({ queryKey: qk.participants(eventId) });
      void qc.invalidateQueries({ queryKey: qk.turnIns(eventId) });
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
      void qc.invalidateQueries({ queryKey: ["events", eventId, "results"] });
    },
  });
}

/** Checks an import of automatic points; nothing is written. */
export function usePreviewAutomaticScores(eventId: string) {
  return useMutation({
    mutationFn: (input: ImportAutomaticScoresInput) =>
      gateways.scoringAdmin.previewAutomaticScores(eventId, input),
  });
}

export function useImportAutomaticScores(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImportAutomaticScoresInput) =>
      gateways.scoringAdmin.importAutomaticScores(eventId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events", eventId, "results"] });
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}

/** Turns in everyone who came in a category or age group, in one request. */
export function useTurnInCategory(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { categoryId: string; input: TurnInCategoryInput }) =>
      gateways.scoringAdmin.turnInCategory(eventId, vars.categoryId, vars.input),
    onSettled: () => {
      // Also after a refusal: the counts in the dialog are read again.
      void qc.invalidateQueries({ queryKey: qk.participantRows(eventId) });
      void qc.invalidateQueries({ queryKey: qk.turnIns(eventId) });
      void qc.invalidateQueries({ queryKey: ["events", eventId, "results"] });
      void qc.invalidateQueries({ queryKey: qk.scoringBoards });
    },
  });
}
