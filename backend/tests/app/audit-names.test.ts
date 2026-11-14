import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import {
  AUDIT_ACTIONS,
  RETIRED_AUDIT_ROUTES,
  auditActionsOfModule,
  auditModuleOf,
} from "../../src/app/audit/auditActions";
import { resolveAuditNames } from "../../src/app/audit/resolveAuditNames";
import { auditModuleSchema } from "../../src/core";
import { auditEntry, auditNameDependencies } from "./audit-test-support";

const created = new Date("2026-10-03T08:00:00Z");

/** One row of every kind of object an audited write can change. */
const rows = {
  eventRepository: [
    { id: "ev-1", name: "Конкурс 2026", shortName: "К26" },
    { id: "ev-2", name: "Конкурс 2025", shortName: "К25" },
  ],
  registrationRepository: [
    { id: "reg-1", code: "P-0042", logtoSubject: "alice" },
    { id: "reg-2", code: "P-0043", logtoSubject: "nameless" },
  ],
  schoolRepository: [{ id: "sch-1", fullName: "ПМГ Иван Вазов" }],
  hotelRepository: [{ id: "hot-1", name: "Хотел Рила" }],
  eventHotelRepository: [{ id: "eh-1", eventId: "ev-1", hotelId: "hot-1" }],
  roomRepository: [{ id: "room-1", eventHotelId: "eh-1", label: "210" }],
  busRepository: [{ id: "bus-1", name: "Автобус 1" }],
  travelGroupRepository: [{ id: "tg-1", name: "ПМГ Иван Вазов" }],
  placementRunRepository: [{ id: "run-1", createdAt: created }],
  categoryRepository: [{ id: "cat-1", name: "Програмиране" }],
  subcategoryRepository: [{ id: "sub-1", name: "8-9 клас" }],
  eventTypeRepository: [{ id: "type-1", name: "Олимпиада" }],
  phaseRepository: [{ id: "ph-1", name: "Финал" }],
  criterionRepository: [{ id: "cr-1", name: "Коректност" }],
  juryAssignmentRepository: [{ id: "jury-1", jurySubject: "bob" }],
  participantGroupRepository: [{ id: "pg-1", name: "Отбор А" }],
  transportOptionGroupRepository: [{ id: "to-1", label: "Тръгване" }],
  scheduleEntryRepository: [
    { id: "se-1", date: "2026-11-12", startTime: "09:30:00", title: "Откриване" },
    { id: "se-2", date: "2026-11-12", startTime: null, title: "Свободно време" },
  ],
  workDeclarationRepository: [{ id: "wd-1", name: "Конфиденциалност" }],
  workDeclarationSignatureRepository: [
    { id: "wds-1", declarationId: "wd-1", subject: "alice" },
  ],
};

async function objectNameOf(
  overrides: Parameters<typeof auditEntry>[0],
): Promise<string | null> {
  const entry = auditEntry(overrides);
  const { dependencies } = auditNameDependencies(rows);
  const { objectNames } = await resolveAuditNames([entry], dependencies);
  return objectNames.get(entry.id) ?? null;
}

describe("audit object names, one per kind", () => {
  test("participant: code and Logto name", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/registrations/:id",
        params: { id: "reg-1" },
      }),
    ).toBe("P-0042 · Name alice");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/participants/:registrationId/arrival",
        params: { eventId: "ev-1", registrationId: "reg-1" },
      }),
    ).toBe("P-0042 · Name alice");
  });

  test("participant without a Logto name: the code alone", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/registrations/:id",
        params: { id: "reg-2" },
      }),
    ).toBe("P-0043");
  });

  test("a route with no object of its own names the entry's registration", async () => {
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/registrations",
        registrationId: "reg-1",
      }),
    ).toBe("P-0042 · Name alice");
  });

  test("school", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/schools/:id",
        params: { id: "sch-1" },
      }),
    ).toBe("ПМГ Иван Вазов");
  });

  test("hotel (catalog)", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/hotels/:hotelId",
        params: { hotelId: "hot-1" },
      }),
    ).toBe("Хотел Рила");
  });

  test("hotel of an event", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/events/:eventId/hotels/:eventHotelId",
        params: { eventHotelId: "eh-1" },
      }),
    ).toBe("Хотел Рила");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/hotels",
        body: { hotelId: "hot-1" },
      }),
    ).toBe("Хотел Рила");
  });

  test("room: hotel and label", async () => {
    expect(
      await objectNameOf({
        method: "PUT",
        route: "/rooms/:roomId/occupants",
        params: { roomId: "room-1" },
      }),
    ).toBe("Хотел Рила · 210");
  });

  test("coach", async () => {
    expect(
      await objectNameOf({
        method: "PUT",
        route: "/events/:eventId/buses/:busId/escorts",
        params: { busId: "bus-1" },
      }),
    ).toBe("Автобус 1");
  });

  test("travel group", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/events/:eventId/accommodation/placements/:travelGroupId",
        params: { travelGroupId: "tg-1" },
      }),
    ).toBe("ПМГ Иван Вазов");
  });

  test("placement run: by its date", async () => {
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/accommodation/placement-runs/:runId/commit",
        params: { runId: "run-1" },
      }),
    ).toBe("Разпределение от 2026-10-03");
  });

  test("category and subcategory", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/categories/:id",
        params: { id: "cat-1" },
      }),
    ).toBe("Програмиране");
    expect(
      await objectNameOf({
        method: "DELETE",
        route: "/subcategories/:id",
        params: { id: "sub-1" },
      }),
    ).toBe("8-9 клас");
  });

  test("event type", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/event-types/:id",
        params: { id: "type-1" },
      }),
    ).toBe("Олимпиада");
  });

  test("event, and the source event of a copy", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/events/:id",
        params: { id: "ev-1" },
      }),
    ).toBe("К26");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/hotels/copy-from/:sourceEventId",
        params: { eventId: "ev-1", sourceEventId: "ev-2" },
      }),
    ).toBe("К25");
  });

  test("phase, criterion and participant group", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/phases/:id",
        params: { id: "ph-1" },
      }),
    ).toBe("Финал");
    expect(
      await objectNameOf({
        method: "DELETE",
        route: "/criteria/:id",
        params: { id: "cr-1" },
      }),
    ).toBe("Коректност");
    expect(
      await objectNameOf({
        method: "DELETE",
        route: "/participant-groups/:id",
        params: { id: "pg-1" },
      }),
    ).toBe("Отбор А");
  });

  test("transport option", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/events/:eventId/transport-options/:groupId",
        params: { groupId: "to-1" },
      }),
    ).toBe("Тръгване");
  });

  test("jury member: removed assignment, and a newly added account", async () => {
    expect(
      await objectNameOf({
        method: "DELETE",
        route: "/jury/:id",
        params: { id: "jury-1" },
      }),
    ).toBe("Name bob");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/jury/assignments",
        body: {
          assignments: [
            { jurySubject: "carol", categoryId: "cat-1" },
            { jurySubject: "bob", categoryId: "cat-1" },
            { jurySubject: "carol", categoryId: "cat-1", phaseId: "ph-1" },
          ],
        },
      }),
    ).toBe("Name carol, Name bob");
  });

  test("jury assignments: one line per assignment, by name", async () => {
    const entry = auditEntry({
      method: "POST",
      route: "/events/:eventId/jury/assignments",
      body: {
        assignments: [
          { jurySubject: "carol", categoryId: "cat-1", subcategoryId: null, phaseId: null },
          { jurySubject: "bob", categoryId: "cat-1", subcategoryId: "sub-1", phaseId: "ph-1" },
          { jurySubject: "bob", categoryId: "gone", subcategoryId: null, phaseId: null },
        ],
      },
    });
    const { dependencies } = auditNameDependencies(rows);
    const { objectDetails } = await resolveAuditNames([entry], dependencies);
    expect(objectDetails.get(entry.id)).toEqual([
      "Name carol → Програмиране · Всички възрастови групи · Всички етапи",
      "Name bob → Програмиране · 8-9 клас · Финал",
      "Name bob → изтрита категория · Всички възрастови групи · Всички етапи",
    ]);
  });

  test("jurors added from a CSV: everyone, new and existing", async () => {
    const entry = auditEntry({
      method: "POST",
      route: "/judges/import",
      body: {
        create: [{ givenName: "Ана", familyName: "Петрова" }],
        existing: ["bob"],
      },
    });
    const { dependencies } = auditNameDependencies(rows);
    const { objectNames, objects, objectDetails } = await resolveAuditNames(
      [entry],
      dependencies,
    );
    expect(objectNames.get(entry.id)).toBe("Ана Петрова, Name bob");
    expect(objects.get(entry.id)).toEqual(["Ана Петрова", "Name bob"]);
    expect(objectDetails.get(entry.id)).toEqual([
      "Нов профил: Ана Петрова",
      "Съществуващ профил: Name bob",
    ]);
  });

  test("a category turned in at once: its names, age group and count", async () => {
    const whole = auditEntry({
      method: "POST",
      route: "/events/:eventId/categories/:categoryId/turn-in",
      params: { eventId: "e1", categoryId: "cat-1" },
      body: { subcategoryId: null, categoryName: "Математика", subcategoryName: null, count: 12 },
    });
    const one = auditEntry({
      method: "POST",
      route: "/events/:eventId/categories/:categoryId/turn-in",
      params: { eventId: "e1", categoryId: "cat-1" },
      body: { subcategoryId: "sub-1", categoryName: "Математика", subcategoryName: "5–7 клас", count: 3 },
    });
    const { dependencies } = auditNameDependencies(rows);
    const { objectNames, objectDetails } = await resolveAuditNames([whole, one], dependencies);
    expect(objectNames.get(whole.id)).toBe("Математика");
    expect(objectDetails.get(whole.id)).toEqual([
      "Всички възрастови групи",
      "Отбелязани като предадени: 12",
    ]);
    expect(objectNames.get(one.id)).toBe("Математика · 5–7 клас");
    expect(objectDetails.get(one.id)).toEqual(["5–7 клас", "Отбелязани като предадени: 3"]);
  });

  test("other writes have no details", async () => {
    const entry = auditEntry({ method: "PATCH", route: "/schools/:id", params: { id: "sch-1" } });
    const { dependencies } = auditNameDependencies(rows);
    const { objectDetails } = await resolveAuditNames([entry], dependencies);
    expect(objectDetails.has(entry.id)).toBe(false);
  });

  test("team: every added account, by name", async () => {
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/team",
        body: { subjects: ["alice", "nameless", "bob"] },
      }),
    ).toBe("Name alice, Name bob");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/team",
        body: { subjects: ["nameless"] },
      }),
    ).toBeNull();
  });

  test("new account: the names typed for it", async () => {
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/team/accounts",
        body: { givenName: "Мария", familyName: "Иванова" },
      }),
    ).toBe("Мария Иванова");
    expect(
      await objectNameOf({ method: "POST", route: "/judges", body: { givenName: "Иван" } }),
    ).toBe("Иван");
    // Recorded before the names were kept.
    expect(
      await objectNameOf({ method: "POST", route: "/events/:eventId/team/accounts" }),
    ).toBeNull();
  });

  test("schedule entry: day, start and title; a day: its date", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/events/:eventId/schedule/entries/:entryId",
        params: { entryId: "se-1" },
      }),
    ).toBe("12.11.2026 · 09:30 · Откриване");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/schedule/entries/:entryId/hidden",
        params: { entryId: "se-2" },
      }),
    ).toBe("12.11.2026 · Свободно време");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/schedule/days/:date/hidden",
        params: { date: "2026-11-13" },
      }),
    ).toBe("13.11.2026");
  });

  test("work declaration; a signature: the person and the declaration", async () => {
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/work-declarations/:id",
        params: { id: "wd-1" },
      }),
    ).toBe("Конфиденциалност");
    expect(
      await objectNameOf({
        method: "PATCH",
        route: "/work-declaration-signatures/:id",
        params: { id: "wds-1" },
      }),
    ).toBe("Name alice · Конфиденциалност");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/work-declaration-signatures",
        body: {
          declarationId: "wd-1",
          declarationName: "Конфиденциалност",
          subject: "alice",
          signedOn: "2026-11-13",
        },
      }),
    ).toBe("Name alice");
  });

  test("scoring config: its category", async () => {
    expect(
      await objectNameOf({
        method: "PUT",
        route: "/events/:eventId/scoring-config",
        body: { categoryId: "cat-1" },
      }),
    ).toBe("Програмиране");
  });

  test("a create names what was typed into the body", async () => {
    expect(
      await objectNameOf({
        method: "POST",
        route: "/schools",
        body: { fullName: "  СУ Св. Климент  " },
      }),
    ).toBe("СУ Св. Климент");
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/hotels/:eventHotelId/rooms",
        body: { label: "301" },
      }),
    ).toBe("301");
  });

  test("a deleted row, or a write with no object, has no name", async () => {
    expect(
      await objectNameOf({
        method: "DELETE",
        route: "/rooms/:roomId",
        params: { roomId: "gone" },
      }),
    ).toBeNull();
    expect(
      await objectNameOf({
        method: "POST",
        route: "/events/:eventId/export/participants",
      }),
    ).toBeNull();
  });
});

describe("resolveAuditNames batching", () => {
  test("many entries cost one read per kind of row", async () => {
    const entries = Array.from({ length: 30 }, (_, i) =>
      auditEntry({
        eventId: i % 2 ? "ev-1" : "ev-2",
        method: "PUT",
        route: "/rooms/:roomId/occupants",
        params: { roomId: "room-1" },
      }),
    );
    const { dependencies, queries } = auditNameDependencies(rows);
    const { eventNames } = await resolveAuditNames(entries, dependencies);

    expect(eventNames.get("ev-1")).toBe("К26");
    expect(eventNames.get("ev-2")).toBe("К25");
    expect(queries.roomRepository).toBe(1);
    expect(queries.hotelRepository).toBe(1);
    expect(queries.eventRepository).toBe(1);
    // direct event hotels (none asked) are skipped; the rooms' one read
    expect(queries.eventHotelRepository).toBe(1);
  });
});

describe("audit catalog", () => {
  test("every mutating route is listed, with a known module", async () => {
    const routes = new Set<string>();
    for (const file of new Glob("*-routes.ts").scanSync("src/http/routes")) {
      const module = await import(`../../src/http/routes/${file}`);
      for (const [name, factory] of Object.entries(module)) {
        if (!name.endsWith("Routes") || typeof factory !== "function") continue;
        for (const route of (factory as (d: never) => { routes: never[] })({} as never)
          .routes as { method: string; path: string }[]) {
          if (["POST", "PUT", "PATCH", "DELETE"].includes(route.method)) {
            routes.add(`${route.method} ${route.path}`);
          }
        }
      }
    }
    expect([...routes].filter((key) => !(key in AUDIT_ACTIONS))).toEqual([]);
    for (const key of Object.keys(AUDIT_ACTIONS)) {
      expect(routes.has(key) !== RETIRED_AUDIT_ROUTES.has(key)).toBe(true);
      expect(auditModuleSchema.safeParse(AUDIT_ACTIONS[key]!.module).success).toBe(
        true,
      );
    }
  });

  test("a module is derived from method and route", () => {
    expect(auditModuleOf("POST", "/schools")).toBe("system");
    expect(auditModuleOf("PATCH", "/registrations/:id")).toBe("events");
    expect(auditModuleOf("POST", "/events/:eventId/buses")).toBe("logistics");
    expect(auditModuleOf("PATCH", "/me/profile")).toBe("self_service");
    expect(auditModuleOf("POST", "/events/:eventId/registrations")).toBe(
      "self_service",
    );
    expect(auditModuleOf("DELETE", "/gone")).toBeNull();
  });

  test("a module's actions are exactly the catalog entries of that module", () => {
    const actions = auditActionsOfModule("scoring");
    expect(actions).toContain("POST /registrations/:registrationId/scores");
    expect(actions).not.toContain("POST /schools");
  });
});
