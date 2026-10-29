import type { MeGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

export function createMeGateway(api: ApiClient): MeGateway {
  return {
    async getPrincipal() {
      return (await unwrap(api.me.$get())).principal;
    },
    async getMe() {
      return await unwrap(api.me.$get());
    },
    async getPortalSchedule(eventId) {
      try {
        return (
          await unwrap(
            api.me.events[":eventId"].schedule.$get({ param: { eventId } }),
          )
        ).schedule;
      } catch (error) {
        // No registration for the event, or the Schedule is not visible.
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async getProfile() {
      try {
        return (await unwrap(api.me.profile.$get())).profile;
      } catch (error) {
        // No profile resolvable (e.g. directory unavailable) — degrade gracefully.
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async getAccountLinking() {
      return (await unwrap(api.me.account.linking.$get())).linking;
    },
    async patchFields(fields) {
      try {
        await unwrap(api.me.profile.$patch({ json: fields }));
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          throw new Error(
            'Личните ви данни вече са попълнени и не могат да се променят. Ако има грешка, свържете се с нас.',
          );
        }
        throw error;
      }
    },
    async setTeacherSubject(teacherSubject) {
      await unwrap(api.me['teacher-subject'].$put({ json: { teacherSubject } }));
    },
    async getParticipantCode() {
      return (await unwrap(api.me['participant-code'].$get())).participantCode;
    },
  };
}
