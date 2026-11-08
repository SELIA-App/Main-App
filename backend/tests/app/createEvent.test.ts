import { describe, expect, test } from "bun:test";
import {
  CopySourceEventNotFoundError,
  createEventFn,
  EventSlugTakenError,
  EventTypeNotFoundError,
} from "../../src/app/event/createEventFn";
import type {
  Category,
  CategoryRepository,
  CriterionRepository,
  CreateCategoryInput,
  CreateSubcategoryInput,
  Event,
  EventHotel,
  EventHotelRepository,
  EventRepository,
  EventScoringConfigRepository,
  EventTypeRepository,
  Phase,
  PhaseRepository,
  Room,
  RegistrationRepository,
  RoomRepository,
  ScoreRepository,
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";
import { fakeCategoryLabelRepository } from "../support/category-labels";

const TYPE_ID = "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb";

/** Scoring repositories for tests that copy no scoring — never touched. */
const noScoringCopy = {
  phaseRepository: {} as PhaseRepository,
  criterionRepository: {
    listByEventCategory: async () => [] as any
  } as any as CriterionRepository,
  eventScoringConfigRepository: {} as EventScoringConfigRepository,
  scoreRepository: {} as ScoreRepository,
  registrationRepository: { listByEvent: async () => [] } as unknown as RegistrationRepository,
  categoryLabelRepository: fakeCategoryLabelRepository([]),
  participationRepository: { getAll: async () => [] },
};

const configuredEvent = {
  id: "event-configured",
  eventTypeId: TYPE_ID,
  startsAt: new Date("2025-10-01T00:00:00Z"),
} as Event;

const sourceEventHotels = [
  {
    id: "source-event-hotel-1",
    eventId: configuredEvent.id,
    hotelId: "hotel-1",
    capacity: 120,
    position: 1,
  },
  {
    id: "source-event-hotel-2",
    eventId: configuredEvent.id,
    hotelId: "hotel-2",
    capacity: null,
    position: 2,
  },
] as EventHotel[];

const sourceRooms = [
  {
    id: "source-room-1",
    eventHotelId: sourceEventHotels[0]!.id,
    label: "101",
    capacity: 3,
  },
  {
    id: "source-room-2",
    eventHotelId: sourceEventHotels[0]!.id,
    label: "102",
    capacity: null,
  },
  {
    id: "source-room-3",
    eventHotelId: sourceEventHotels[1]!.id,
    label: "Къща 11-хол",
    capacity: 4,
  },
] as Room[];

const templateCategories: Category[] = [
  {
    id: "cat-template-1",
    eventTypeId: TYPE_ID,
    eventId: null,
    name: "Алгоритмично програмиране",
    slug: "algoritmichno-programirane",
    isGroup: false,
    maxGroupSize: null,
    groupFormingDeadline: null,
    additionalOnly: false,
    hiddenFromPublic: false,
    allowedRoles: null,
    requiresCategoryId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: "cat-template-2",
    eventTypeId: TYPE_ID,
    eventId: null,
    name: "Информационни технологии",
    slug: "informatsionni-tehnologii",
    isGroup: false,
    maxGroupSize: null,
    groupFormingDeadline: null,
    additionalOnly: false,
    hiddenFromPublic: false,
    allowedRoles: null,
    requiresCategoryId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const templateSubcategories: Record<string, Subcategory[]> = {
  "cat-template-1": [
    {
      id: "sub-1-1",
      categoryId: "cat-template-1",
      name: "5–7 клас",
      minGrade: 5,
      maxGrade: 7,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "sub-1-2",
      categoryId: "cat-template-1",
      name: "8–9 клас",
      minGrade: 8,
      maxGrade: 9,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
  "cat-template-2": [
    {
      id: "sub-2-1",
      categoryId: "cat-template-2",
      name: "10–12 клас",
      minGrade: 10,
      maxGrade: 12,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
};

describe("createEventFn — categories and subcategories copying", () => {
  test("automatically copies categories and subcategories from the event type as event-owned entities", async () => {
    const createdCategories: Category[] = [];
    const createdSubcategories: Subcategory[] = [];
    let catSeq = 0;
    let subSeq = 0;

    const eventRepository = {
      findBySlug: async () => null,
      getAll: async () => [],
      create: async (input: Record<string, unknown>) =>
        ({ id: "event-100", ...input }) as Event,
    } as unknown as EventRepository;

    const eventTypeRepository = {
      get: async (id: string) => (id === TYPE_ID ? { id: TYPE_ID } : null),
    } as unknown as EventTypeRepository;

    const categoryRepository = {
      listByEventType: async (typeId: string) =>
        typeId === TYPE_ID ? templateCategories : [],
      create: async (input: CreateCategoryInput) => {
        const row: Category = {
          id: `new-cat-${++catSeq}`,
          eventId: input.eventId ?? null,
          eventTypeId: input.eventTypeId ?? null,
          name: input.name,
          slug: input.slug,
          isGroup: false,
          maxGroupSize: null,
          groupFormingDeadline: null,
          additionalOnly: false,
          hiddenFromPublic: false,
          allowedRoles: null,
          requiresCategoryId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        createdCategories.push(row);
        return row;
      },
    } as unknown as CategoryRepository;

    const subcategoryRepository = {
      listByCategory: async (categoryId: string) =>
        templateSubcategories[categoryId] ?? [],
      create: async (input: CreateSubcategoryInput) => {
        const row: Subcategory = {
          id: `new-sub-${++subSeq}`,
          categoryId: input.categoryId,
          name: input.name,
          minGrade: input.minGrade ?? null,
          maxGrade: input.maxGrade ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        createdSubcategories.push(row);
        return row;
      },
    } as unknown as SubcategoryRepository;

    const event = await createEventFn(
      {
        name: "SELIA IT 2026",
        shortName: "SELIA",
        slug: "selia-it-2026",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2026-11-01T00:00:00Z"),
        endsAt: new Date("2026-11-03T00:00:00Z"),
      },
      {
        eventRepository,
        eventTypeRepository,
        categoryRepository,
        subcategoryRepository,
        eventHotelRepository: { listByEvent: async () => [] } as unknown as EventHotelRepository,
        roomRepository: { listByEventHotels: async () => [] } as unknown as RoomRepository,
        ...noScoringCopy,
      },
    );

    expect(event.id).toBe("event-100");
    expect(event.slug).toBe("selia-it-2026");

    // All categories copied and event-owned
    expect(createdCategories).toHaveLength(2);
    expect(createdCategories[0]).toMatchObject({
      id: "new-cat-1",
      eventId: "event-100",
      eventTypeId: null,
      name: "Алгоритмично програмиране",
      slug: "algoritmichno-programirane"
    });
    expect(createdCategories[1]).toMatchObject({
      id: "new-cat-2",
      eventId: "event-100",
      eventTypeId: null,
      name: "Информационни технологии",
      slug: "informatsionni-tehnologii"
    });

    // All subcategories copied and remapped to new category ids
    expect(createdSubcategories).toHaveLength(3);
    expect(createdSubcategories[0]).toMatchObject({
      id: "new-sub-1",
      categoryId: "new-cat-1",
      name: "5–7 клас",
      minGrade: 5,
      maxGrade: 7,
    });
    expect(createdSubcategories[1]).toMatchObject({
      id: "new-sub-2",
      categoryId: "new-cat-1",
      name: "8–9 клас",
      minGrade: 8,
      maxGrade: 9,
    });
    expect(createdSubcategories[2]).toMatchObject({
      id: "new-sub-3",
      categoryId: "new-cat-2",
      name: "10–12 клас",
      minGrade: 10,
      maxGrade: 12,
    });
  });

  test("subsequent changes to event type templates do not affect event categories", async () => {
    // Mutable template store
    const localTemplates: Category[] = [
      {
        id: "cat-tmpl",
        eventTypeId: TYPE_ID,
        eventId: null,
        name: "Original Name",
        slug: "original-name",
        isGroup: false,
        maxGroupSize: null,
        groupFormingDeadline: null,
        additionalOnly: false,
        hiddenFromPublic: false,
        allowedRoles: null,
        requiresCategoryId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    const localCategories: Category[] = [];

    const categoryRepository = {
      listByEventType: async () => [...localTemplates],
      create: async (input: CreateCategoryInput) => {
        const cat: Category = {
          id: "event-cat-1",
          eventId: input.eventId ?? null,
          eventTypeId: null,
          name: input.name,
          slug: input.slug,
          isGroup: false,
          maxGroupSize: null,
          groupFormingDeadline: null,
          additionalOnly: false,
          hiddenFromPublic: false,
          allowedRoles: null,
          requiresCategoryId: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        localCategories.push(cat);
        return cat;
      },
    } as unknown as CategoryRepository;

    await createEventFn(
      {
        name: "Event",
        shortName: "SELIA",
        slug: "event",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2026-11-01T00:00:00Z"),
        endsAt: new Date("2026-11-03T00:00:00Z"),
      },
      {
        eventRepository: {
          findBySlug: async () => null,
          getAll: async () => [],
          create: async (input: Record<string, unknown>) => ({ id: "event-1", ...input }) as Event,
        } as unknown as EventRepository,
        eventTypeRepository: {
          get: async () => ({ id: TYPE_ID }),
        } as unknown as EventTypeRepository,
        categoryRepository,
        subcategoryRepository: {
          listByCategory: async () => [],
          create: async () => ({} as Subcategory),
        } as unknown as SubcategoryRepository,
        eventHotelRepository: { listByEvent: async () => [] } as unknown as EventHotelRepository,
        roomRepository: { listByEventHotels: async () => [] } as unknown as RoomRepository,
        ...noScoringCopy,
      },
    );

    expect(localCategories[0]!.name).toBe("Original Name");

    // Modify the template later
    localTemplates[0]!.name = "Changed Template Name";

    // Event category remains unchanged
    expect(localCategories[0]!.name).toBe("Original Name");
  });

  test("throws EventTypeNotFoundError if the event type does not exist", async () => {
    await expect(
      createEventFn(
        {
          name: "Invalid Event",
          shortName: "SELIA",
          slug: "invalid-event",
          eventTypeId: "unknown-type",
          startsAt: new Date("2026-11-01T00:00:00Z"),
          endsAt: new Date("2026-11-03T00:00:00Z"),
        },
        {
          eventRepository: {} as EventRepository,
          eventTypeRepository: { get: async () => null } as unknown as EventTypeRepository,
          categoryRepository: {} as CategoryRepository,
          subcategoryRepository: {} as SubcategoryRepository,
          eventHotelRepository: {} as EventHotelRepository,
          roomRepository: {} as RoomRepository,
          ...noScoringCopy,
        },
      ),
    ).rejects.toBeInstanceOf(EventTypeNotFoundError);
  });

  test("creates an untyped event without querying or copying categories", async () => {
    let queriedCategories = false;
    let createdCategories = false;

    const event = await createEventFn(
      {
        name: "Standalone Event",
        shortName: "SELIA",
        slug: "standalone-event",
        eventTypeId: null,
        startsAt: new Date("2026-11-01T00:00:00Z"),
        endsAt: new Date("2026-11-03T00:00:00Z"),
      },
      {
        eventRepository: {
          findBySlug: async () => null,
          getAll: async () => [],
          create: async (input: Record<string, unknown>) =>
            ({ id: "new-standalone-event", ...input }) as Event,
        } as unknown as EventRepository,
        eventTypeRepository: {} as EventTypeRepository,
        categoryRepository: {
          listByEventType: async () => {
            queriedCategories = true;
            return [];
          },
          create: async () => {
            createdCategories = true;
            return {} as Category;
          },
        } as unknown as CategoryRepository,
        subcategoryRepository: {} as SubcategoryRepository,
        eventHotelRepository: { listByEvent: async () => [] } as unknown as EventHotelRepository,
        roomRepository: { listByEventHotels: async () => [] } as unknown as RoomRepository,
        ...noScoringCopy,
      },
    );

    expect(event.id).toBe("new-standalone-event");
    expect(queriedCategories).toBe(false);
    expect(createdCategories).toBe(false);
  });

  test("error during category copy propagates up (triggering transaction rollback)", async () => {
    const error = new Error("DB unique constraint violation on category");

    await expect(
      createEventFn(
        {
          name: "SELIA IT 2026",
          shortName: "SELIA",
          slug: "selia-it-2026",
          eventTypeId: TYPE_ID,
          startsAt: new Date("2026-11-01T00:00:00Z"),
          endsAt: new Date("2026-11-03T00:00:00Z"),
        },
        {
          eventRepository: {
            findBySlug: async () => null,
            getAll: async () => [],
            create: async (input: Record<string, unknown>) =>
              ({ id: "event-fail", ...input }) as Event,
          } as unknown as EventRepository,
          eventTypeRepository: {
            get: async () => ({ id: TYPE_ID }),
          } as unknown as EventTypeRepository,
          categoryRepository: {
            listByEventType: async () => [templateCategories[0]!],
            create: async () => {
              throw error;
            },
          } as unknown as CategoryRepository,
          subcategoryRepository: {
            listByCategory: async () => [],
            create: async () => ({} as Subcategory),
          } as unknown as SubcategoryRepository,
          eventHotelRepository: { listByEvent: async () => [] } as unknown as EventHotelRepository,
          roomRepository: { listByEventHotels: async () => [] } as unknown as RoomRepository,
          ...noScoringCopy,
        },
      ),
    ).rejects.toThrow(error);
  });

  test("error during subcategory copy propagates up (triggering transaction rollback)", async () => {
    const error = new Error("DB subcategory insert error");

    await expect(
      createEventFn(
        {
          name: "SELIA IT 2026",
          shortName: "SELIA",
          slug: "selia-it-2026",
          eventTypeId: TYPE_ID,
          startsAt: new Date("2026-11-01T00:00:00Z"),
          endsAt: new Date("2026-11-03T00:00:00Z"),
        },
        {
          eventRepository: {
            findBySlug: async () => null,
            getAll: async () => [],
            create: async (input: Record<string, unknown>) =>
              ({ id: "event-fail-sub", ...input }) as Event,
          } as unknown as EventRepository,
          eventTypeRepository: {
            get: async () => ({ id: TYPE_ID }),
          } as unknown as EventTypeRepository,
          categoryRepository: {
            listByEventType: async () => [templateCategories[0]!],
            create: async (input: CreateCategoryInput) =>
              ({ id: "cat-1", ...input }) as Category,
          } as unknown as CategoryRepository,
          subcategoryRepository: {
            listByCategory: async () => [templateSubcategories["cat-template-1"]![0]!],
            create: async () => {
              throw error;
            },
          } as unknown as SubcategoryRepository,
          eventHotelRepository: { listByEvent: async () => [] } as unknown as EventHotelRepository,
          roomRepository: { listByEventHotels: async () => [] } as unknown as RoomRepository,
          ...noScoringCopy,
        },
      ),
    ).rejects.toThrow(error);
  });
});

describe("createEventFn — copying from chosen events", () => {
  /** An event store holding `configuredEvent` plus whatever gets created. */
  function eventRepositoryWith(...known: Event[]) {
    return {
      findBySlug: async () => null,
      get: async (id: string) => known.find((e) => e.id === id) ?? null,
      getAll: async () => {
        throw new Error("must not search for a source event");
      },
      create: async (input: Record<string, unknown>) =>
        ({ id: "new-event", ...input }) as Event,
    } as unknown as EventRepository;
  }

  const noCategories = {
    categoryRepository: {
      listByEventType: async () => [],
    } as unknown as CategoryRepository,
    subcategoryRepository: {} as SubcategoryRepository,
    eventTypeRepository: {
      get: async () => ({ id: TYPE_ID }),
    } as unknown as EventTypeRepository,
  };

  test("copies hotels, capacities and rooms from the named event", async () => {
    // The fakes store only what the use-case passes (no timestamps).
    const createdEventHotels: Partial<EventHotel>[] = [];
    const createdRooms: Partial<Room>[] = [];

    const eventHotelRepository = {
      listByEvent: async (eventId: string) =>
        eventId === configuredEvent.id ? sourceEventHotels : [],
      create: async (input: Record<string, unknown>) => {
        const row = {
          id: `new-event-hotel-${createdEventHotels.length + 1}`,
          ...input,
        } as EventHotel;
        createdEventHotels.push(row);
        return row;
      },
    } as unknown as EventHotelRepository;

    const roomRepository = {
      listByEventHotels: async (eventHotelIds: string[]) =>
        sourceRooms.filter((room) => eventHotelIds.includes(room.eventHotelId)),
      create: async (input: Record<string, unknown>) => {
        const row = {
          id: `new-room-${createdRooms.length + 1}`,
          ...input,
        } as Room;
        createdRooms.push(row);
        return row;
      },
    } as unknown as RoomRepository;

    const newEvent = { id: "new-event" } as Event;
    const event = await createEventFn(
      {
        name: "SELIA 2027",
        shortName: "SELIA",
        slug: "selia-2027",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2027-10-01T00:00:00Z"),
        endsAt: new Date("2027-10-03T00:00:00Z"),
        copyHotelsFromEventId: configuredEvent.id,
      },
      {
        ...noCategories,
        ...noScoringCopy,
        // `newEvent` is known so copyEventHotelsFn's target check passes.
        eventRepository: eventRepositoryWith(configuredEvent, newEvent),
        eventHotelRepository,
        roomRepository,
      },
    );

    expect(event.id).toBe("new-event");
    expect(createdEventHotels).toEqual([
      {
        id: "new-event-hotel-1",
        eventId: "new-event",
        hotelId: "hotel-1",
        capacity: 120,
        position: 1,
      },
      {
        id: "new-event-hotel-2",
        eventId: "new-event",
        hotelId: "hotel-2",
        capacity: null,
        position: 2,
      },
    ]);
    expect(createdRooms).toEqual([
      { id: "new-room-1", eventHotelId: "new-event-hotel-1", label: "101", capacity: 3 },
      { id: "new-room-2", eventHotelId: "new-event-hotel-1", label: "102", capacity: null },
      { id: "new-room-3", eventHotelId: "new-event-hotel-2", label: "Къща 11-хол", capacity: 4 },
    ]);
  });

  test("copies nothing when no source event is named", async () => {
    const event = await createEventFn(
      {
        name: "SELIA 2027",
        shortName: "SELIA",
        slug: "selia-2027",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2027-10-01T00:00:00Z"),
        endsAt: new Date("2027-10-03T00:00:00Z"),
      },
      {
        ...noCategories,
        ...noScoringCopy,
        eventRepository: eventRepositoryWith(configuredEvent),
        // Any call on these would throw: nothing implicit may happen.
        eventHotelRepository: {} as EventHotelRepository,
        roomRepository: {} as RoomRepository,
      },
    );

    expect(event.id).toBe("new-event");
  });

  test("copies scoring from a different event than hotels", async () => {
    const scoringSource = {
      id: "event-scoring-source",
      eventTypeId: TYPE_ID,
    } as Event;
    const createdPhases: Record<string, unknown>[] = [];
    const listedPhasesFor: string[] = [];

    await createEventFn(
      {
        name: "SELIA 2027",
        shortName: "SELIA",
        slug: "selia-2027",
        eventTypeId: TYPE_ID,
        startsAt: new Date("2027-10-01T00:00:00Z"),
        endsAt: new Date("2027-10-03T00:00:00Z"),
        copyScoringFromEventId: scoringSource.id,
      },
      {
        ...noCategories,
        ...noScoringCopy,
        categoryRepository: {
          listByEventType: async () => [],
          listByEvent: async () => [],
        } as unknown as CategoryRepository,
        eventRepository: eventRepositoryWith(configuredEvent, scoringSource),
        eventHotelRepository: {} as EventHotelRepository,
        roomRepository: {} as RoomRepository,
        scoreRepository: {} as ScoreRepository,
        registrationRepository: { listByEvent: async () => [] } as unknown as RegistrationRepository,
        phaseRepository: {
          listByEvent: async (eventId: string) => {
            listedPhasesFor.push(eventId);
            return eventId === scoringSource.id
              ? ([{ id: "phase-1", slug: "final", name: "Финал", order: 1 }] as Phase[])
              : [];
          },
          create: async (input: Record<string, unknown>) => {
            createdPhases.push(input);
            return { id: "new-phase-1", ...input } as Phase;
          },
        } as unknown as PhaseRepository,
        criterionRepository: {
          listByEvent: async () => [],
        } as unknown as CriterionRepository,
        eventScoringConfigRepository: {
          listByEvent: async () => [],
        } as unknown as EventScoringConfigRepository,
      },
    );

    expect(listedPhasesFor).toEqual([scoringSource.id, "new-event"]);
    expect(createdPhases).toEqual([
      { eventId: "new-event", slug: "final", name: "Финал", order: 1 },
    ]);
  });

  test("rejects an unknown source event before creating anything", async () => {
    let created = false;
    const eventRepository = eventRepositoryWith();
    eventRepository.create = async () => {
      created = true;
      return {} as Event;
    };

    await expect(
      createEventFn(
        {
          name: "SELIA 2027",
          shortName: "SELIA",
          slug: "selia-2027",
          eventTypeId: TYPE_ID,
          startsAt: new Date("2027-10-01T00:00:00Z"),
          endsAt: new Date("2027-10-03T00:00:00Z"),
          copyHotelsFromEventId: "8f2b1c0e-0000-4000-8000-000000000000",
        },
        {
          ...noCategories,
          ...noScoringCopy,
          eventRepository,
          eventHotelRepository: {} as EventHotelRepository,
          roomRepository: {} as RoomRepository,
        },
      ),
    ).rejects.toBeInstanceOf(CopySourceEventNotFoundError);
    expect(created).toBe(false);
  });
});

describe("createEventFn slug", () => {
  test("refuses a slug another event already uses", async () => {
    let created = false;
    await expect(
      createEventFn(
        {
          name: "SELIA IT 2026",
          shortName: "SELIA",
          slug: "2026-informatika",
          startsAt: new Date("2026-11-01T00:00:00Z"),
          endsAt: new Date("2026-11-03T00:00:00Z"),
        },
        {
          eventRepository: {
            findBySlug: async (slug: string) =>
              slug === "2026-informatika" ? ({ id: "other" } as Event) : null,
            create: async () => {
              created = true;
              return {} as Event;
            },
          } as unknown as EventRepository,
        } as never,
      ),
    ).rejects.toBeInstanceOf(EventSlugTakenError);
    expect(created).toBe(false);
  });
});
