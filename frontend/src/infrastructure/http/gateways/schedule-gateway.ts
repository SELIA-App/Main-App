import type { ScheduleGateway } from "@/core/ports";
import { ApiError, type ApiClient, unwrap } from "../apiClient";

export function createScheduleGateway(api: ApiClient): ScheduleGateway {
  const schedule = (eventId: string) => ({ param: { eventId } });
  const entry = (eventId: string, entryId: string) => ({
    param: { eventId, entryId },
  });
  return {
    async get(eventId) {
      const { schedule: view } = await unwrap(
        api.events[":eventId"].schedule.$get(schedule(eventId)),
      );
      return view;
    },
    async update(eventId, input) {
      await unwrap(
        api.events[":eventId"].schedule.$patch({ ...schedule(eventId), json: input }),
      );
    },
    async createEntry(eventId, input) {
      const { entry: created } = await unwrap(
        api.events[":eventId"].schedule.entries.$post({
          ...schedule(eventId),
          json: input,
        }),
      );
      return created;
    },
    async updateEntry(eventId, entryId, expectedUpdatedAt, input) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].$patch({
          ...entry(eventId, entryId),
          json: { ...input, expectedUpdatedAt },
        }),
      );
      return updated;
    },
    async setEntryHidden(eventId, entryId, expectedUpdatedAt, hidden) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].hidden.$post({
          ...entry(eventId, entryId),
          json: { hidden, expectedUpdatedAt },
        }),
      );
      return updated;
    },
    async setDayHidden(eventId, date, hidden) {
      const { updated } = await unwrap(
        api.events[":eventId"].schedule.days[":date"].hidden.$post({
          param: { eventId, date },
          json: { hidden },
        }),
      );
      return updated;
    },
    async withdrawEntry(eventId, entryId, expectedUpdatedAt) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].$delete({
          ...entry(eventId, entryId),
          query: { expectedUpdatedAt },
        }),
      );
      return updated;
    },
    async restoreEntry(eventId, entryId, expectedUpdatedAt) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].restore.$post({
          ...entry(eventId, entryId),
          json: { expectedUpdatedAt },
        }),
      );
      return updated;
    },
    async purgeEntry(eventId, entryId, expectedUpdatedAt) {
      await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].purge.$delete({
          ...entry(eventId, entryId),
          query: { expectedUpdatedAt },
        }),
      );
    },
    async listStaff(eventId) {
      const { staff } = await unwrap(
        api.events[":eventId"].schedule.staff.$get(schedule(eventId)),
      );
      return staff;
    },
    async setOwners(eventId, entryId, expectedUpdatedAt, owners) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].owners.$put({
          ...entry(eventId, entryId),
          json: { expectedUpdatedAt, owners },
        }),
      );
      return updated;
    },
    async moveEntry(eventId, entryId, expectedUpdatedAt, input) {
      const { entry: updated } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].move.$post({
          ...entry(eventId, entryId),
          json: { ...input, expectedUpdatedAt },
        }),
      );
      return updated;
    },
    async entryHistory(eventId, entryId) {
      const { history } = await unwrap(
        api.events[":eventId"].schedule.entries[":entryId"].history.$get(
          entry(eventId, entryId),
        ),
      );
      return history;
    },
    async myTasks(eventId) {
      return unwrap(api.events[":eventId"].schedule["my-tasks"].$get(schedule(eventId)));
    },
    async workload(eventId, date) {
      return unwrap(
        api.events[":eventId"].schedule.workload.$get({
          ...schedule(eventId),
          query: { date },
        }),
      );
    },
    async listLocations(eventId) {
      const { locations } = await unwrap(
        api.events[":eventId"].schedule.locations.$get(schedule(eventId)),
      );
      return locations;
    },
    async createLocation(eventId, name) {
      await unwrap(
        api.events[":eventId"].schedule.locations.$post({
          ...schedule(eventId),
          json: { name },
        }),
      );
    },
    async renameLocation(eventId, locationId, name) {
      await unwrap(
        api.events[":eventId"].schedule.locations[":locationId"].$patch({
          param: { eventId, locationId },
          json: { name },
        }),
      );
    },
    async deleteLocation(eventId, locationId) {
      await unwrap(
        api.events[":eventId"].schedule.locations[":locationId"].$delete({
          param: { eventId, locationId },
        }),
      );
    },
    async copySource(eventId, sourceEventId) {
      return unwrap(
        api.events[":eventId"].schedule["copy-source"].$get({
          param: { eventId },
          query: { sourceEventId },
        }),
      );
    },
    async copy(eventId, input) {
      return unwrap(
        api.events[":eventId"].schedule.copy.$post({
          param: { eventId },
          json: input,
        }),
      );
    },
    async exportExcel(eventId) {
      const res = await api.events[":eventId"].schedule["export.xlsx"].$get({
        param: { eventId },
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
