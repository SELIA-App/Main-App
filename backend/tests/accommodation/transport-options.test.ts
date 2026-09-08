import { describe, expect, test } from "bun:test";
import {
  assertTransportOptionsFn,
  deleteTransportOptionGroupFn,
  InvalidTransportOptionsError,
  TransportOptionGroupNotFoundError,
  updateTransportOptionGroupFn,
} from "../../src/app/accommodation/transportOptionFns";
import {
  checkTransportOptions,
  type TransportOptionGroup,
  type TransportOptionGroupRepository,
} from "../../src/core";

const group = (
  overrides: Partial<TransportOptionGroup> & { id: string },
): TransportOptionGroup => ({
  eventId: "e1",
  transportationType: "organized_plovdiv",
  label: "Кога пристигаш в Пловдив?",
  required: true,
  sortOrder: 0,
  choices: ["преди 12:00", "между 12:00 и 15:00", "след 15:00"],
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const arrival = group({ id: "g-arrival" });
const stop = group({
  id: "g-stop",
  label: "Спирка",
  required: false,
  choices: ["Централна гара", "Тракия"],
});
const sofiaTime = group({
  id: "g-sofia",
  transportationType: "organized_sofia",
  label: "Час на тръгване",
  choices: ["10:00", "12:00"],
});
const groups = [arrival, stop, sofiaTime];

describe("checkTransportOptions", () => {
  test("accepts a complete, valid answer set for the route", () => {
    expect(
      checkTransportOptions(groups, "organized_plovdiv", {
        "g-arrival": "след 15:00",
        "g-stop": "Тракия",
      }),
    ).toEqual([]);
  });

  test("optional groups may be left unanswered", () => {
    expect(
      checkTransportOptions(groups, "organized_plovdiv", {
        "g-arrival": "преди 12:00",
      }),
    ).toEqual([]);
  });

  test("a missing required answer is an issue on that group", () => {
    const issues = checkTransportOptions(groups, "organized_plovdiv", {});
    expect(issues.map((i) => i.groupId)).toEqual(["g-arrival"]);
  });

  test("staff mode waives required answers but still rejects bad choices", () => {
    const lenient = { enforceRequired: false };
    expect(checkTransportOptions(groups, "organized_plovdiv", {}, lenient)).toEqual([]);
    expect(
      checkTransportOptions(groups, "organized_plovdiv", { "g-stop": "Марс" }, lenient),
    ).toHaveLength(1);
  });

  test("an answer outside the configured choices is rejected", () => {
    const issues = checkTransportOptions(groups, "organized_plovdiv", {
      "g-arrival": "в полунощ",
    });
    expect(issues).toHaveLength(1);
    expect(issues[0].groupId).toBe("g-arrival");
  });

  test("answers to another route's group are unknown for this route", () => {
    const issues = checkTransportOptions(groups, "organized_plovdiv", {
      "g-arrival": "преди 12:00",
      "g-sofia": "10:00",
    });
    expect(issues.map((i) => i.groupId)).toEqual(["g-sofia"]);
  });

  test("a personal route accepts no answers at all", () => {
    expect(checkTransportOptions(groups, "personal", null)).toEqual([]);
    expect(checkTransportOptions(groups, null, {})).toEqual([]);
    expect(
      checkTransportOptions(groups, "personal", { "g-arrival": "преди 12:00" }),
    ).toHaveLength(1);
  });

  test("an event with no groups configured accepts an organised route as-is", () => {
    expect(checkTransportOptions([], "organized_sofia", null)).toEqual([]);
  });
});

function repo(rows: TransportOptionGroup[]) {
  const deleted: string[] = [];
  const repository = {
    get: async (id: string) => rows.find((r) => r.id === id) ?? null,
    listByEvent: async (eventId: string) =>
      rows.filter((r) => r.eventId === eventId),
    update: async (id: string, data: Partial<TransportOptionGroup>) => {
      const row = rows.find((r) => r.id === id);
      return row ? { ...row, ...data } : null;
    },
    delete: async (id: string) => {
      deleted.push(id);
    },
  } as unknown as TransportOptionGroupRepository;
  return { repository, deleted };
}

describe("transport option group use-cases", () => {
  test("assertTransportOptionsFn throws a 400 carrying the issues", async () => {
    const { repository } = repo(groups);
    const error = await assertTransportOptionsFn(
      {
        eventId: "e1",
        transportationType: "organized_plovdiv",
        transportationOptions: {},
      },
      { transportOptionGroupRepository: repository },
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvalidTransportOptionsError);
    expect((error as InvalidTransportOptionsError).status).toBe(400);
    expect((error as InvalidTransportOptionsError).issues[0].groupId).toBe(
      "g-arrival",
    );
  });

  test("update refuses a group that belongs to another event", async () => {
    const { repository } = repo(groups);
    await expect(
      updateTransportOptionGroupFn(
        { eventId: "other-event", groupId: "g-arrival", input: { label: "x" } },
        { transportOptionGroupRepository: repository },
      ),
    ).rejects.toBeInstanceOf(TransportOptionGroupNotFoundError);
  });

  test("update applies the patch to a group of the event", async () => {
    const { repository } = repo(groups);
    const updated = await updateTransportOptionGroupFn(
      { eventId: "e1", groupId: "g-stop", input: { required: true } },
      { transportOptionGroupRepository: repository },
    );
    expect(updated.required).toBe(true);
    expect(updated.label).toBe("Спирка");
  });

  test("delete removes only a group of the event", async () => {
    const { repository, deleted } = repo(groups);
    await expect(
      deleteTransportOptionGroupFn(
        { eventId: "other-event", groupId: "g-stop" },
        { transportOptionGroupRepository: repository },
      ),
    ).rejects.toBeInstanceOf(TransportOptionGroupNotFoundError);
    await deleteTransportOptionGroupFn(
      { eventId: "e1", groupId: "g-stop" },
      { transportOptionGroupRepository: repository },
    );
    expect(deleted).toEqual(["g-stop"]);
  });
});
