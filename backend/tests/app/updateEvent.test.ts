import { describe, expect, test } from "bun:test";
import { updateEventFn } from "../../src/app/event/updateEventFn";
import {
  updateEventInputSchema,
  type Event,
  type EventRepository,
} from "../../src/core";

describe("updateEventFn", () => {
  test("updates event fields and leaves eventTypeId unchanged even if passed", async () => {
    let updatedPatch: Partial<Event> | undefined;

    const eventRepository = {
      findBySlug: async () => null,
      update: async (_id: string, patch: Partial<Event>) => {
        updatedPatch = patch;
        return {
          id: "event-1",
          name: "Updated Name",
          slug: "updated-name",
          eventTypeId: "original-type-id",
          status: "open",
          startsAt: new Date("2026-10-01T00:00:00Z"),
          endsAt: new Date("2026-10-03T00:00:00Z"),
          registrationOpensAt: null,
          registrationClosesAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as Event;
      },
    } as unknown as EventRepository;

    const result = await updateEventFn(
      {
        id: "event-1",
        input: {
          name: "Updated Name",
          status: "open",
          // Attempting to bypass type checking to pass eventTypeId:
          ...({ eventTypeId: "attempted-new-type-id" } as Record<string, unknown>),
        },
      },
      { eventRepository },
    );

    expect(result).not.toBeNull();
    expect(result?.eventTypeId).toBe("original-type-id");
    // Ensure eventTypeId was NOT included in the patch passed to repository
    expect(updatedPatch).toBeDefined();
    expect("eventTypeId" in updatedPatch!).toBe(false);
    expect(updatedPatch!.name).toBe("Updated Name");
    expect(updatedPatch!.status).toBe("open");
  });

  test("regenerates slug when name changes", async () => {
    let capturedSlug: string | undefined;

    const eventRepository = {
      findBySlug: async (slug: string) => {
        if (slug === "clashing-name") {
          return { id: "other-event", slug: "clashing-name" } as Event;
        }
        return null;
      },
      update: async (_id: string, patch: Partial<Event>) => {
        capturedSlug = patch.slug;
        return { id: "event-1", ...patch } as Event;
      },
    } as unknown as EventRepository;

    await updateEventFn(
      {
        id: "event-1",
        input: { name: "Clashing Name" },
      },
      { eventRepository },
    );

    expect(capturedSlug).toBe("clashing-name-2");
  });
});

describe("updateEventInputSchema", () => {
  test("strips eventTypeId if provided in input data", () => {
    const parsed = updateEventInputSchema.parse({
      name: "SELIA 2026",
      status: "open",
      eventTypeId: "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb",
    });

    expect(parsed.name).toBe("SELIA 2026");
    expect(parsed.status).toBe("open");
    expect("eventTypeId" in parsed).toBe(false);
  });
});
