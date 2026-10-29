import { describe, expect, test } from "bun:test";
import {
  createScheduleEntryBodySchema,
  SCHEDULE_LIMITS,
  setScheduleEntryOwnersBodySchema,
} from "../../src/core";

const valid = { date: "2026-10-10", title: "Откриване" };

describe("schedule entry body", () => {
  test("applies defaults", () => {
    expect(createScheduleEntryBodySchema.parse(valid)).toMatchObject({
      audiences: [],
      links: [],
      hidden: false,
      description: "",
      notes: "",
    });
  });

  test("enforces the limits", () => {
    const bad = (extra: Record<string, unknown>) =>
      createScheduleEntryBodySchema.safeParse({ ...valid, ...extra }).success;
    expect(bad({ title: "" })).toBe(false);
    expect(bad({ title: "я".repeat(SCHEDULE_LIMITS.title + 1) })).toBe(false);
    expect(bad({ description: "я".repeat(SCHEDULE_LIMITS.description + 1) })).toBe(false);
    expect(bad({ notes: "я".repeat(SCHEDULE_LIMITS.notes + 1) })).toBe(false);
    expect(bad({ links: Array(21).fill("https://a.bg") })).toBe(false);
    expect(bad({ links: Array(20).fill("https://a.bg") })).toBe(true);
    expect(bad({ audiences: ["nobody"] })).toBe(false);
    expect(bad({ audiences: ["jury", "jury"] })).toBe(false);
    expect(bad({ date: "2026-02-30" })).toBe(false);
  });

  test("links are http or https only", () => {
    const link = (url: string) =>
      createScheduleEntryBodySchema.safeParse({ ...valid, links: [url] }).success;
    expect(link("https://example.bg/x")).toBe(true);
    expect(link("http://example.bg")).toBe(true);
    expect(link("javascript:alert(1)")).toBe(false);
    expect(link("ftp://example.bg")).toBe(false);
    expect(link("not a url")).toBe(false);
  });

  test("times are HH:MM, end after start, never across midnight", () => {
    const times = (startTime: string | null, endTime: string | null) =>
      createScheduleEntryBodySchema.safeParse({ ...valid, startTime, endTime }).success;
    expect(times("09:00", "10:30")).toBe(true);
    expect(times("09:00", null)).toBe(true);
    expect(times(null, null)).toBe(true);
    expect(times("10:00", "09:00")).toBe(false);
    expect(times("10:00", "10:00")).toBe(false);
    expect(times(null, "10:00")).toBe(false);
    expect(times("24:00", null)).toBe(false);
    expect(times("9:00", null)).toBe(false);
  });
});

describe("owners body", () => {
  const base = { expectedUpdatedAt: "2026-10-01T08:00:00.000Z" };

  test("tasks are at most 500 chars and owners are unique", () => {
    const parse = (owners: unknown) =>
      setScheduleEntryOwnersBodySchema.safeParse({ ...base, owners }).success;
    expect(parse([{ subject: "a", task: "я".repeat(500) }])).toBe(true);
    expect(parse([{ subject: "a", task: "я".repeat(501) }])).toBe(false);
    expect(parse([{ subject: "a" }, { subject: "a" }])).toBe(false);
  });
});
