import type { RegistrationGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

export function createRegistrationGateway(api: ApiClient): RegistrationGateway {
  return {
    async register(eventId, form) {
      return (
        await unwrap(
          api.events[":eventId"].registrations.$post({
            param: { eventId },
            json: form,
          }),
        )
      ).registration;
    },
    async listParticipants(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].participants.$get({ param: { eventId } }),
        )
      ).participants;
    },
    async listTurnIns(eventId) {
      return (
        await unwrap(
          api.events[":eventId"]["turn-ins"].$get({ param: { eventId } }),
        )
      ).participants;
    },
    async setTurnedIn(id, turnedIn) {
      return (
        await unwrap(
          api.registrations[":id"]["turn-in"].$patch({
            param: { id },
            json: { turnedIn },
          }),
        )
      ).registration;
    },
    async getMine(eventId) {
      try {
        return (
          await unwrap(
            api.events[":eventId"].registrations.me.$get({
              param: { eventId },
            }),
          )
        ).registration;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async listMine() {
      return (await unwrap(api.me.registrations.$get())).registrations;
    },
    async updateMine(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"].registrations.me.$patch({
            param: { eventId },
            json: input,
          }),
        )
      ).registration;
    },
    async cancelMine(eventId, reason) {
      return (
        await unwrap(
          api.events[":eventId"].registrations.me.cancel.$post({
            param: { eventId },
            json: { reason },
          }),
        )
      ).registration;
    },
    async adminCancel(id, reason) {
      return (
        await unwrap(
          api.registrations[":id"].cancel.$post({
            param: { id },
            json: reason ? { reason } : {},
          }),
        )
      ).registration;
    },
    async adminUpdate(id, input) {
      return (
        await unwrap(
          api.registrations[":id"].$patch({ param: { id }, json: input }),
        )
      ).registration;
    },
    async adminUpdateProfile(id, input) {
      await unwrap(api.registrations[":id"].profile.$patch({ param: { id }, json: input }));
    },
    async getExportSchema(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].export.participants.schema.$get({
            param: { eventId },
          }),
        )
      ).schema;
    },
    async exportParticipants(eventId, input) {
      const res = await api.events[":eventId"].export.participants.$post({
        param: { eventId },
        json: input,
      });
      if (!res.ok) {
        let msg = res.statusText || "Export failed";
        try {
          const err = (await res.json()) as { message?: string };
          if (err?.message) msg = err.message;
        } catch {}
        throw new ApiError(res.status, msg);
      }
      return await res.blob();
    },
  };
}
