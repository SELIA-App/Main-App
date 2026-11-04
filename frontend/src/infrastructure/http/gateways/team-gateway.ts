import type { TeamGateway } from "@/core/ports";
import { type ApiClient, unwrap } from "../apiClient";

export function createTeamGateway(api: ApiClient): TeamGateway {
  const team = (eventId: string) => ({ param: { eventId } });
  return {
    async list(eventId) {
      const { members } = await unwrap(
        api.events[":eventId"].team.$get(team(eventId)),
      );
      return members;
    },
    async searchCandidates(eventId, q) {
      const { candidates } = await unwrap(
        api.events[":eventId"].team.candidates.$get({
          ...team(eventId),
          query: { q },
        }),
      );
      return candidates;
    },
    async add(eventId, subjects) {
      const { members } = await unwrap(
        api.events[":eventId"].team.$post({ ...team(eventId), json: { subjects } }),
      );
      return members;
    },
    async createAccount(eventId, input) {
      const { credentials } = await unwrap(
        api.events[":eventId"].team.accounts.$post({ ...team(eventId), json: input }),
      );
      return credentials;
    },
    async listRoles(eventId) {
      const { roles } = await unwrap(
        api.events[":eventId"].team.roles.$get(team(eventId)),
      );
      return roles;
    },
    async setRoles(eventId, subject, roleIds) {
      const { members } = await unwrap(
        api.events[":eventId"].team[":subject"].roles.$put({
          param: { eventId, subject },
          json: { roleIds },
        }),
      );
      return members;
    },
    async remove(eventId, subject) {
      await unwrap(
        api.events[":eventId"].team[":subject"].$delete({
          param: { eventId, subject },
        }),
      );
    },
  };
}
