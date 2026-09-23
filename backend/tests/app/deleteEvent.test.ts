import { describe, expect, test } from "bun:test";
import {
  EventDeletionConfirmationError,
  EventDeletionNotFoundError,
  EventHasRegistrationsError,
  deleteEventFn,
} from "../../src/app/event/deleteEventFn";
import {
  deleteEventBodySchema,
  type Event,
  type EventRepository,
  type RegistrationRepository,
} from "../../src/core";

const event = {
  id: "event-1",
  name: "SELIA IT 2026",
  slug: "selia-it-2026",
  status: "draft",
} as Event;

function createMocks(
  existing: Event | null,
  existingRegistrations: any[] = [],
) {
  const deletedIds: string[] = [];
  const eventRepository = {
    get: async (id: string) => (id === event.id ? existing : null),
    delete: async (id: string) => {
      deletedIds.push(id);
    },
  } as unknown as EventRepository;

  const registrationRepository = {
    getAll: async () => existingRegistrations,
  } as unknown as RegistrationRepository;

  return {
    dependencies: { eventRepository, registrationRepository },
    deletedIds,
  };
}

describe("deleteEventFn", () => {
  test("successfully deletes an empty event (0 registrations) via eventRepository.delete", async () => {
    const { dependencies, deletedIds } = createMocks(event, []);

    await deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: "Duplicate event was created by mistake.",
      },
      dependencies,
    );

    expect(deletedIds).toEqual([event.id]);
  });

  test("rejects deletion with EventHasRegistrationsError (409) if registrations exist", async () => {
    const { dependencies, deletedIds } = createMocks(event, [
      { id: "reg-1", eventId: event.id },
    ]);

    const promise = deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: "Duplicate event was created by mistake.",
      },
      dependencies,
    );

    await expect(promise).rejects.toBeInstanceOf(EventHasRegistrationsError);
    await expect(promise).rejects.toMatchObject({ status: 409 });
    expect(deletedIds).toEqual([]);
  });

  test("rejects a missing event with EventDeletionNotFoundError (404)", async () => {
    const { dependencies, deletedIds } = createMocks(null, []);

    const promise = deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: "Duplicate event was created by mistake.",
      },
      dependencies,
    );

    await expect(promise).rejects.toBeInstanceOf(EventDeletionNotFoundError);
    await expect(promise).rejects.toMatchObject({ status: 404 });
    expect(deletedIds).toEqual([]);
  });

  test("rejects a mismatched confirmation name with EventDeletionConfirmationError (400)", async () => {
    const { dependencies, deletedIds } = createMocks(event, []);

    const promise = deleteEventFn(
      {
        id: event.id,
        confirmationName: "Another event",
        deletionReason: "Duplicate event was created by mistake.",
      },
      dependencies,
    );

    await expect(promise).rejects.toBeInstanceOf(EventDeletionConfirmationError);
    await expect(promise).rejects.toMatchObject({ status: 400 });
    expect(deletedIds).toEqual([]);
  });

  test("rejects an invalid reason length (<10 or >500) with EventDeletionConfirmationError (400)", async () => {
    const { dependencies, deletedIds } = createMocks(event, []);

    // Less than 10 characters
    const shortPromise = deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: "Too short",
      },
      dependencies,
    );
    await expect(shortPromise).rejects.toBeInstanceOf(EventDeletionConfirmationError);
    await expect(shortPromise).rejects.toMatchObject({ status: 400 });

    // More than 500 characters
    const longReason = "a".repeat(501);
    const longPromise = deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: longReason,
      },
      dependencies,
    );
    await expect(longPromise).rejects.toBeInstanceOf(EventDeletionConfirmationError);
    await expect(longPromise).rejects.toMatchObject({ status: 400 });

    // Schema validation also rejects invalid lengths
    expect(
      deleteEventBodySchema.safeParse({
        confirmationName: event.name,
        deletionReason: "Too short",
      }).success,
    ).toBe(false);
    expect(
      deleteEventBodySchema.safeParse({
        confirmationName: event.name,
        deletionReason: longReason,
      }).success,
    ).toBe(false);

    expect(deletedIds).toEqual([]);
  });
});
