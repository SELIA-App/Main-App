import { describe, expect, test } from "bun:test";
import {
  intervalOf,
  intervalsOverlap,
  overlapsFor,
  overlappingIds,
  placedOf,
  placementsByOwner,
  toMinutes,
} from "../../src/app/schedule/intervals";

const span = (start: string, end: string) => ({
  start: toMinutes(start),
  end: toMinutes(end),
});

describe("time of day", () => {
  test("HH:MM and HH:MM:SS to minutes", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toMinutes("09:30:00")).toBe(570);
  });

  test("an untimed entry has no interval; a start alone is a point", () => {
    expect(intervalOf(null, null)).toBeNull();
    expect(intervalOf(null, "10:00")).toBeNull();
    expect(intervalOf("10:00", null)).toEqual({ start: 600, end: 600 });
    expect(intervalOf("10:00", "11:30")).toEqual({ start: 600, end: 690 });
  });
});

describe("overlap rule", () => {
  test("intervals that share time overlap, symmetrically", () => {
    expect(intervalsOverlap(span("10:00", "11:00"), span("10:30", "12:00"))).toBe(true);
    expect(intervalsOverlap(span("10:30", "12:00"), span("10:00", "11:00"))).toBe(true);
    expect(intervalsOverlap(span("10:00", "12:00"), span("10:30", "11:00"))).toBe(true);
  });

  test("back to back does not overlap", () => {
    expect(intervalsOverlap(span("10:00", "11:00"), span("11:00", "12:00"))).toBe(false);
  });

  test("apart does not overlap", () => {
    expect(intervalsOverlap(span("09:00", "10:00"), span("10:30", "11:00"))).toBe(false);
  });

  test("a point overlaps only the intervals that strictly contain it", () => {
    const point = span("11:00", "11:00");
    expect(intervalsOverlap(point, span("10:30", "12:00"))).toBe(true);
    expect(intervalsOverlap(point, span("11:00", "12:00"))).toBe(false);
    expect(intervalsOverlap(point, span("10:00", "11:00"))).toBe(false);
    expect(intervalsOverlap(point, point)).toBe(false);
  });
});

describe("placements and overlaps", () => {
  const entry = (
    id: string,
    startTime: string | null,
    endTime: string | null,
    extra: { date?: string; withdrawnAt?: Date | null } = {},
  ) => ({
    id,
    date: extra.date ?? "2026-10-10",
    startTime,
    endTime,
    withdrawnAt: extra.withdrawnAt ?? null,
  });

  test("withdrawn and untimed entries are not placed", () => {
    expect(placedOf(entry("a", "10:00", "11:00", { withdrawnAt: new Date() }))).toBeNull();
    expect(placedOf(entry("b", null, null))).toBeNull();
    expect(placedOf(entry("c", "10:00", null))?.interval).toEqual(span("10:00", "10:00"));
  });

  test("overlapping ids are the others on the same date only", () => {
    const a = placedOf(entry("a", "10:00", "11:00"))!;
    const others = [
      placedOf(entry("b", "10:30", "12:00"))!,
      placedOf(entry("other-day", "10:30", "12:00", { date: "2026-10-11" }))!,
      placedOf(entry("touching", "11:00", "12:00"))!,
    ];
    expect(overlappingIds(a, others)).toEqual(["b"]);
  });

  test("overlapsFor looks only at the subject's placements", () => {
    const entries = [
      entry("a", "10:00", "11:00"),
      entry("b", "10:30", "12:00"),
      entry("c", "10:30", "12:00"),
    ];
    const owners = [
      { entryId: "a", ownerSubject: "me" },
      { entryId: "b", ownerSubject: "me" },
      { entryId: "c", ownerSubject: "someone-else" },
    ];
    const placements = placementsByOwner(entries, owners);
    expect(overlapsFor(entries[0]!, "me", placements)).toEqual(["b"]);
    expect(overlapsFor(entries[0]!, "someone-else", placements)).toEqual(["c"]);
    expect(overlapsFor(entries[0]!, "nobody", placements)).toEqual([]);
  });

  test("a withdrawn entry overlaps nothing", () => {
    const entries = [
      entry("a", "10:00", "11:00", { withdrawnAt: new Date() }),
      entry("b", "10:30", "12:00"),
    ];
    const owners = [
      { entryId: "a", ownerSubject: "me" },
      { entryId: "b", ownerSubject: "me" },
    ];
    expect(
      overlapsFor(entries[0]!, "me", placementsByOwner(entries, owners)),
    ).toEqual([]);
  });
});
