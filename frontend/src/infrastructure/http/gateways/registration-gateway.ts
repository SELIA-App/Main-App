import type { RegistrationGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";
import {
  fetchParticipantList,
  toEventParticipant,
  toTurnInParticipants,
} from "./participant-list";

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
    async listParticipantRows(eventId, options) {
      return fetchParticipantList(api, eventId, options?.includeCancelled);
    },
    async listParticipants(eventId) {
      const { participants } = await fetchParticipantList(api, eventId, true);
      return participants.map((row) => toEventParticipant(row, eventId));
    },
    async listTurnIns(eventId) {
      const { participants } = await fetchParticipantList(api, eventId);
      return participants.flatMap(toTurnInParticipants);
    },
    async setTurnedIn(id, turnedIn, categoryId) {
      return (
        await unwrap(
          api.registrations[":id"]["turn-in"].$patch({
            param: { id },
            json: categoryId ? { turnedIn, categoryId } : { turnedIn },
          }),
        )
      ).registration;
    },
    async turnInChanges(eventId, since) {
      return unwrap(
        api.events[":eventId"]["turn-ins"].changes.$get({
          param: { eventId },
          query: since ? { since } : {},
        }),
      );
    },
    async certificateChanges(eventId, since) {
      return unwrap(
        api.events[":eventId"].certificates.changes.$get({
          param: { eventId },
          query: since ? { since } : {},
        }),
      );
    },
    async setCertificate(id, input) {
      return (
        await unwrap(
          api.registrations[":id"].certificate.$patch({
            param: { id },
            json: input,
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
    async adminSetStatus(id, status) {
      return (
        await unwrap(
          api.registrations[":id"].status.$patch({
            param: { id },
            json: { status },
          }),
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
    async exportParticipantTable(eventId, report) {
      const res = await api.events[":eventId"].export["participant-table"].$post({
        param: { eventId },
        json: report,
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
