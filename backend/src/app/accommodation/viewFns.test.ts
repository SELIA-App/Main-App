import { expect, test } from "bun:test";
import {
  makeAccommodationDeps,
  registration,
} from "../../../tests/accommodation/fakes";
import { parseSubstitutionSnapshot } from "../../core";
import { listOperationalParticipantsFn } from "./viewFns";
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const old = uuid(1),
  next = uuid(2),
  bus = uuid(3),
  group = uuid(4);
const reason = (ref = next, busName = "Автобус 1", groupName = "Група 1") =>
  `Заменен от Иван (12345) [ref:${ref};bus:${bus}|${encodeURIComponent(busName)};group:${group}|${encodeURIComponent(groupName)}]`;
const historical = (id = old, ref = next) =>
  registration({
    id,
    status: "cancelled_by_admin",
    cancellationReason: reason(ref),
  });
test("active projection and totals exclude historical rows; terminal replacement supplies coach/group", async () => {
  const { dependencies } = makeAccommodationDeps({
    registrations: [historical(), registration({ id: next })],
    buses: [{ id: "current-bus", eventId: "event-1", name: "Current" }],
    busAssignments: [
      {
        id: "assignment",
        eventId: "event-1",
        registrationId: next,
        busId: "current-bus",
      },
    ],
    logistics: [
      {
        id: "log",
        eventId: "event-1",
        registrationId: old,
        boardedAt: new Date(),
        arrivedAt: new Date(),
        badgeIssuedAt: new Date(),
        willAttend: true,
      },
    ],
  });
  const view = await listOperationalParticipantsFn(
    { eventId: "event-1" },
    dependencies,
  );
  expect(view.participants.map((row) => row.registration.id)).toEqual([next]);
  expect(view.totals).toMatchObject({
    total: 1,
    boarded: 0,
    arrived: 0,
    badgesIssued: 0,
  });
  expect(view.historicalSubstitutions).toHaveLength(1);
  expect(view.historicalSubstitutions[0]?.bus?.name).toBe("Current");
  expect(view.historicalSubstitutions[0]?.travelGroup).toEqual(
    view.participants[0]?.travelGroup,
  );
});
test("ordinary cancellation of successor preserves snapshot with deleted catalog objects", async () => {
  const { dependencies } = makeAccommodationDeps({
    registrations: [
      historical(),
      registration({
        id: next,
        status: "cancelled_by_participant",
        cancellationReason: "Отказ",
      }),
    ],
  });
  const view = await listOperationalParticipantsFn(
    { eventId: "event-1" },
    dependencies,
  );
  expect(view.participants).toEqual([]);
  expect(view.totals.total).toBe(0);
  expect(view.historicalSubstitutions[0]).toMatchObject({
    bus: { id: bus, name: "Автобус 1" },
    travelGroup: { id: group, name: "Група 1" },
  });
});
test("catalog display names override embedded snapshot when still present", async () => {
  const { dependencies } = makeAccommodationDeps({
    registrations: [historical()],
    buses: [{ id: bus, eventId: "event-1", name: "Renamed bus" }],
    travelGroups: [
      {
        id: group,
        eventId: "event-1",
        name: "Renamed group",
        schoolId: null,
        ownerRegistrationId: "owner-1",
      },
    ],
  });
  const view = await listOperationalParticipantsFn(
    { eventId: "event-1" },
    dependencies,
  );
  expect(view.historicalSubstitutions[0]).toMatchObject({
    bus: { name: "Renamed bus" },
    travelGroup: { name: "Renamed group" },
  });
});
test("replacement chain follows multiple substitutions to active terminal", async () => {
  const { dependencies } = makeAccommodationDeps({
    registrations: [
      historical(),
      historical(next, uuid(5)),
      registration({ id: uuid(5) }),
    ],
    buses: [{ id: "current", eventId: "event-1", name: "Terminal" }],
    busAssignments: [
      {
        id: "ba",
        eventId: "event-1",
        registrationId: uuid(5),
        busId: "current",
      },
    ],
  });
  const view = await listOperationalParticipantsFn(
    { eventId: "event-1" },
    dependencies,
  );
  expect(view.historicalSubstitutions.map((row) => row.bus?.name)).toEqual([
    "Terminal",
    "Terminal",
  ]);
  expect(view.totals.total).toBe(1);
});
for (const failure of [
  "cycle",
  "foreign",
  "missing",
  "malformed",
  "depth",
] as const) {
  test(`history handles ${failure} safely`, async () => {
    const source = historical();
    const records = [source];
    if (failure === "cycle") records.push(historical(next, old));
    if (failure === "foreign")
      records.push(registration({ id: next, eventId: "foreign" }));
    if (failure === "malformed")
      source.cancellationReason = reason("not-a-uuid");
    if (failure === "depth") {
      source.cancellationReason = reason(uuid(10));
      for (let i = 10; i < 21; i++)
        records.push(historical(uuid(i), uuid(i + 1)));
      records.push(registration({ id: uuid(21) }));
    }
    const { dependencies } = makeAccommodationDeps({ registrations: records });
    const view = await listOperationalParticipantsFn(
      { eventId: "event-1" },
      dependencies,
    );
    expect(view.historicalSubstitutions[0]?.bus).toEqual({
      id: bus,
      name: "Автобус 1",
    });
    expect(
      view.participants.every((row) => row.registration.eventId === "event-1"),
    ).toBe(true);
  });
}
test("snapshot parser validates UUIDs, handles encoding failures and empty labels", () => {
  expect(parseSubstitutionSnapshot(reason(next, "", ""))).toMatchObject({
    valid: true,
    bus: { name: "Архивиран/Изтрит автобус" },
    travelGroup: { name: "Архивирана/Изтрита група" },
  });
  expect(
    parseSubstitutionSnapshot(
      reason().replace(encodeURIComponent("Автобус 1"), "%ZZ"),
    ),
  ).toMatchObject({ valid: false, bus: { name: "Архивиран/Изтрит автобус" } });
  expect(parseSubstitutionSnapshot("Заменен от broken")).toMatchObject({
    valid: false,
  });
  expect(parseSubstitutionSnapshot("Обикновен отказ")).toBeNull();
  expect(
    parseSubstitutionSnapshot(reason().replace(bus, "bad"))?.bus,
  ).toBeNull();
});
