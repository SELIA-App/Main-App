import { describe, expect, test } from "bun:test";
import { EventSlugTakenError } from "../../src/app/event/createEventFn";
import { updateEventFn } from "../../src/app/event/updateEventFn";
import {
  eventSlugSchema,
  updateEventInputSchema,
  type Event,
  type EventRepository,
  type Phase,
  type PhaseRepository,
} from "../../src/core";

const phaseRepository = {
  get: async () => null,
} as unknown as PhaseRepository;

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
      { eventRepository, phaseRepository },
    );

    expect(result).not.toBeNull();
    expect(result?.eventTypeId).toBe("original-type-id");
    // Ensure eventTypeId was NOT included in the patch passed to repository
    expect(updatedPatch).toBeDefined();
    expect("eventTypeId" in updatedPatch!).toBe(false);
    expect(updatedPatch!.name).toBe("Updated Name");
    expect(updatedPatch!.status).toBe("open");
  });

  test("renaming the event leaves the slug alone", async () => {
    let patch: Partial<Event> | undefined;
    const eventRepository = {
      findBySlug: async () => null,
      update: async (_id: string, p: Partial<Event>) => {
        patch = p;
        return { id: "event-1", ...p } as Event;
      },
    } as unknown as EventRepository;

    await updateEventFn(
      { id: "event-1", input: { name: "Clashing Name" } },
      { eventRepository, phaseRepository },
    );

    expect(patch).toBeDefined();
    expect("slug" in patch!).toBe(false);
  });

  test("sets the slug the admin sends, also when it is the event's own", async () => {
    let patch: Partial<Event> | undefined;
    const eventRepository = {
      findBySlug: async (slug: string) =>
        slug === "2026-informatika"
          ? ({ id: "event-1", slug } as Event)
          : null,
      update: async (_id: string, p: Partial<Event>) => {
        patch = p;
        return { id: "event-1", ...p } as Event;
      },
    } as unknown as EventRepository;

    await updateEventFn(
      { id: "event-1", input: { slug: "2026-informatika" } },
      { eventRepository, phaseRepository },
    );

    expect(patch?.slug).toBe("2026-informatika");
  });

  test("refuses a slug another event already uses", async () => {
    let updated = false;
    const eventRepository = {
      findBySlug: async (slug: string) => ({ id: "other-event", slug }) as Event,
      update: async () => {
        updated = true;
        return null;
      },
    } as unknown as EventRepository;

    await expect(
      updateEventFn(
        { id: "event-1", input: { slug: "2026-informatika" } },
        { eventRepository, phaseRepository },
      ),
    ).rejects.toBeInstanceOf(EventSlugTakenError);
    expect(updated).toBe(false);
  });

  test("accepts a current scoring phase owned by the event", async () => {
    let patch: Partial<Event> | undefined;
    const eventRepository = {
      findBySlug: async () => null,
      update: async (_id: string, value: Partial<Event>) => {
        patch = value;
        return { id: "event-1", ...value } as Event;
      },
    } as unknown as EventRepository;
    const ownedPhaseRepository = {
      get: async () => ({ id: "phase-1", eventId: "event-1" }) as Phase,
    } as unknown as PhaseRepository;

    await updateEventFn(
      { id: "event-1", input: { currentPhaseId: "phase-1" } },
      { eventRepository, phaseRepository: ownedPhaseRepository },
    );

    expect(patch?.currentPhaseId).toBe("phase-1");
  });
});

describe("eventSlugSchema", () => {
  test("accepts lowercase Latin, digits and single inner hyphens", () => {
    for (const slug of ["2026-informatika", "selia", "a1-b2-c3"]) {
      expect(eventSlugSchema.safeParse(slug).success).toBe(true);
    }
  });

  test("rejects anything else", () => {
    for (const slug of [
      "",
      "Informatika",
      "информатика",
      "2026_informatika",
      "2026--informatika",
      "-2026",
      "2026-",
      "with space",
      "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb",
      "a".repeat(81),
    ]) {
      expect(eventSlugSchema.safeParse(slug).success).toBe(false);
    }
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

  test("accepts a nullable current scoring phase", () => {
    const parsed = updateEventInputSchema.parse({
      currentPhaseId: null,
    });

    expect(parsed.currentPhaseId).toBeNull();
  });
});
