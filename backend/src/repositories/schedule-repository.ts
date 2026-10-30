import type {
  CreateScheduleEntryChangeInput,
  CreateScheduleEntryInput,
  CreateScheduleInput,
  CreateScheduleLocationInput,
  DatabaseService,
  Schedule,
  ScheduleEntry,
  ScheduleEntryChange,
  ScheduleEntryChangeRepository,
  ScheduleEntryOwner,
  ScheduleEntryOwnerRepository,
  ScheduleEntryRepository,
  ScheduleLocation,
  ScheduleLocationRepository,
  ScheduleRepository,
} from "../core";
import { DatabaseTable } from "./config";
import { getGenericRepository } from "./generic-repository";

export function getScheduleRepository(
  databaseService: DatabaseService,
): ScheduleRepository {
  const base = getGenericRepository<Schedule, CreateScheduleInput>(
    DatabaseTable.SCHEDULES,
    databaseService,
  );
  const findByEvent = (eventId: string) =>
    base.findOne([{ field: "eventId", operator: "eq", value: eventId }]);

  return {
    ...base,
    findByEvent,
    async ensureForEvent(eventId) {
      // Insert-if-absent on the unique event_id, then read: race-free when
      // two requests open a new Schedule at once.
      await databaseService.upsert<Schedule>(
        DatabaseTable.SCHEDULES,
        { eventId },
        ["eventId"],
      );
      return (await findByEvent(eventId))!;
    },
  };
}

export function getScheduleLocationRepository(
  databaseService: DatabaseService,
): ScheduleLocationRepository {
  const base = getGenericRepository<
    ScheduleLocation,
    CreateScheduleLocationInput
  >(DatabaseTable.SCHEDULE_LOCATIONS, databaseService);

  return {
    ...base,
    listBySchedule(scheduleId) {
      return base.getAll({
        constraints: [
          { field: "scheduleId", operator: "eq", value: scheduleId },
        ],
        orderBy: { field: "sortOrder", direction: "asc" },
      });
    },
  };
}

export function getScheduleEntryRepository(
  databaseService: DatabaseService,
): ScheduleEntryRepository {
  const base = getGenericRepository<ScheduleEntry, CreateScheduleEntryInput>(
    DatabaseTable.SCHEDULE_ENTRIES,
    databaseService,
  );

  return {
    ...base,
    listBySchedule(scheduleId) {
      return base.getAll({
        constraints: [
          { field: "scheduleId", operator: "eq", value: scheduleId },
        ],
        orderBy: { field: "date", direction: "asc" },
      });
    },
    listByDate(scheduleId, date) {
      return base.getAll({
        constraints: [
          { field: "scheduleId", operator: "eq", value: scheduleId },
          { field: "date", operator: "eq", value: date },
        ],
      });
    },
    async countByLocation(locationId) {
      const rows = await base.getAll({
        constraints: [
          { field: "locationId", operator: "eq", value: locationId },
        ],
        columns: ["id"],
      });
      return rows.length;
    },
  };
}

export function getScheduleEntryOwnerRepository(
  databaseService: DatabaseService,
): ScheduleEntryOwnerRepository {
  return {
    async listByEntries(entryIds) {
      if (entryIds.length === 0) return [];
      return databaseService.getAll<ScheduleEntryOwner>(
        DatabaseTable.SCHEDULE_ENTRY_OWNERS,
        {
          constraints: [{ field: "entryId", operator: "in", value: entryIds }],
          orderBy: { field: "sortOrder", direction: "asc" },
        },
      );
    },
    async replaceForEntry(entryId, owners) {
      await databaseService.deleteMany(DatabaseTable.SCHEDULE_ENTRY_OWNERS, [
        { field: "entryId", operator: "eq", value: entryId },
      ]);
      for (const [sortOrder, owner] of owners.entries()) {
        await databaseService.create(DatabaseTable.SCHEDULE_ENTRY_OWNERS, {
          entryId,
          ownerSubject: owner.subject,
          task: owner.task,
          sortOrder,
        });
      }
    },
  };
}

export function getScheduleEntryChangeRepository(
  databaseService: DatabaseService,
): ScheduleEntryChangeRepository {
  return {
    async record(input: CreateScheduleEntryChangeInput) {
      await databaseService.create(DatabaseTable.SCHEDULE_ENTRY_CHANGES, input);
    },
    listByEntry(entryId) {
      return databaseService.getAll<ScheduleEntryChange>(
        DatabaseTable.SCHEDULE_ENTRY_CHANGES,
        {
          constraints: [{ field: "entryId", operator: "eq", value: entryId }],
          orderBy: { field: "createdAt", direction: "asc" },
        },
      );
    },
  };
}
