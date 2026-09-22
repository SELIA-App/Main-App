import { describe, expect, test } from "bun:test";
import {
  EventDeletionConfirmationError,
  EventDeletionNotFoundError,
  deleteEventFn,
} from "../../src/app/event/deleteEventFn";
import {
  deleteEventBodySchema,
  type Event,
  type EventRepository,
} from "../../src/core";

const event = { id: "event-1", name: "SELIA IT 2026" } as Event;

function repositoryFor(existing: Event | null) {
  const deletedIds: string[] = [];
  const repository = {
    get: async (id: string) => (id === event.id ? existing : null),
    delete: async (id: string) => {
      deletedIds.push(id);
    },
  } as unknown as EventRepository;
  return { repository, deletedIds };
}

describe("deleteEventFn", () => {
  test("deletes only after the exact event name and a valid reason are supplied", async () => {
    const { repository, deletedIds } = repositoryFor(event);

    await deleteEventFn(
      {
        id: event.id,
        confirmationName: event.name,
        deletionReason: "Duplicate event was created by mistake.",
      },
      { eventRepository: repository },
    );

    expect(deletedIds).toEqual([event.id]);
  });

  test("rejects a mismatched event name without deleting", async () => {
    const { repository, deletedIds } = repositoryFor(event);

    await expect(
      deleteEventFn(
        {
          id: event.id,
          confirmationName: "Another event",
          deletionReason: "Duplicate event was created by mistake.",
        },
        { eventRepository: repository },
      ),
    ).rejects.toBeInstanceOf(EventDeletionConfirmationError);

    expect(deletedIds).toEqual([]);
  });

  test("rejects a missing event", async () => {
    const { repository } = repositoryFor(null);

    await expect(
      deleteEventFn(
        {
          id: event.id,
          confirmationName: event.name,
          deletionReason: "Duplicate event was created by mistake.",
        },
        { eventRepository: repository },
      ),
    ).rejects.toBeInstanceOf(EventDeletionNotFoundError);
  });

  test("requires a meaningful deletion reason", () => {
    expect(
      deleteEventBodySchema.safeParse({
        confirmationName: event.name,
        deletionReason: "Too short",
      }).success,
    ).toBe(false);
  });
});
