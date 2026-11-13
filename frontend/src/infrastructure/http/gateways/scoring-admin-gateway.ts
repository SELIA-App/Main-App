import type { ScoringAdminGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createScoringAdminGateway(api: ApiClient): ScoringAdminGateway {
  return {
    async listJudges() {
      return (await unwrap(api.judges.$get())).judges;
    },
    async createJudge(input) {
      return (await unwrap(api.judges.$post({ json: input }))).credentials;
    },
    async previewJurorImport(rows) {
      return (await unwrap(api.judges.import.preview.$post({ json: { rows } }))).rows;
    },
    async importJurors(input) {
      return (await unwrap(api.judges.import.$post({ json: input }))).result;
    },

    async listJury(eventId) {
      return await unwrap(
        api.events[":eventId"].jury.$get({ param: { eventId } }),
      );
    },
    async assignJury(eventId, assignments) {
      return (
        await unwrap(
          api.events[":eventId"].jury.assignments.$post({
            param: { eventId },
            json: { assignments },
          }),
        )
      ).assignments;
    },
    async removeJury(id) {
      await unwrap(api.jury[":id"].$delete({ param: { id } }));
    },

    async listConfigs(eventId) {
      return (
        await unwrap(
          api.events[":eventId"]["scoring-config"].$get({ param: { eventId } }),
        )
      ).configs;
    },
    async upsertConfig(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"]["scoring-config"].$put({
            param: { eventId },
            json: input,
          }),
        )
      ).config;
    },

    async listPhases(eventId) {
      return (
        await unwrap(api.events[":eventId"].phases.$get({ param: { eventId } }))
      ).phases;
    },
    async createPhase(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"].phases.$post({
            param: { eventId },
            json: input,
          }),
        )
      ).phase;
    },
    async updatePhase(id, input) {
      return (
        await unwrap(api.phases[":id"].$patch({ param: { id }, json: input }))
      ).phase;
    },
    async deletePhase(id) {
      await unwrap(api.phases[":id"].$delete({ param: { id } }));
    },
    async setCurrentPhase(eventId, phaseId) {
      await unwrap(
        api.events[":eventId"]["current-phase"].$put({
          param: { eventId },
          json: { phaseId },
        }),
      );
    },

    async setCategoryGrouping(eventId, categoryId, input) {
      await unwrap(
        api.events[":eventId"].categories[":categoryId"].grouping.$put({
          param: { eventId, categoryId },
          json: input,
        }),
      );
    },

    async setCriteria(eventId, categoryId, criteria) {
      return (
        await unwrap(
          api.events[":eventId"].categories[":categoryId"].criteria.$put({
            param: { eventId, categoryId },
            json: { criteria },
          }),
        )
      ).criteria;
    },

    async copyFrom(eventId, sourceEventId) {
      return (
        await unwrap(
          api.events[":eventId"].scoring["copy-from"][":sourceEventId"].$post({
            param: { eventId, sourceEventId },
          }),
        )
      ).copied;
    },

    async listGroups(eventId, categoryId) {
      return (
        await unwrap(
          api.events[":eventId"].categories[":categoryId"][
            "participant-groups"
          ].$get({ param: { eventId, categoryId } }),
        )
      ).groups;
    },
    async createGroup(eventId, categoryId, name) {
      await unwrap(
        api.events[":eventId"].categories[":categoryId"][
          "participant-groups"
        ].$post({ param: { eventId, categoryId }, json: { name } }),
      );
    },
    async deleteGroup(id) {
      await unwrap(api["participant-groups"][":id"].$delete({ param: { id } }));
    },
    async assignGroup(registrationId, participantGroupId, categoryId) {
      await unwrap(
        api.registrations[":registrationId"]["participant-group"].$patch({
          param: { registrationId },
          json: categoryId ? { participantGroupId, categoryId } : { participantGroupId },
        }),
      );
    },

    async previewAutomaticScores(eventId, input) {
      return unwrap(
        api.events[":eventId"].scores.import.preview.$post({
          param: { eventId },
          json: input,
        }),
      );
    },

    async importAutomaticScores(eventId, input) {
      return unwrap(
        api.events[":eventId"].scores.import.$post({
          param: { eventId },
          json: input,
        }),
      );
    },
    async turnInCategory(eventId, categoryId, input) {
      return unwrap(
        api.events[":eventId"].categories[":categoryId"]["turn-in"].$post({
          param: { eventId, categoryId },
          json: input,
        }),
      );
    },
  };
}
