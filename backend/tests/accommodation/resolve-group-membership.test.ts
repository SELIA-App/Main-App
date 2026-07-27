import { describe, expect, test } from "bun:test";
import {
  registrationsNeedingSingletonGroup,
  resolveGroupMembership,
  type GroupableRegistration,
  type GroupIndex,
} from "../../src/app/accommodation/resolveGroupMembership";

const reg = (
  id: string,
  opts: Partial<Omit<GroupableRegistration, "id">> = {},
): GroupableRegistration => ({
  id,
  logtoSubject: opts.logtoSubject ?? `sub-${id}`,
  schoolId: opts.schoolId ?? null,
  guardianSubject: opts.guardianSubject ?? null,
});

const index = (parts: Partial<GroupIndex> = {}): GroupIndex => ({
  bySchool: parts.bySchool ?? new Map(),
  byOwner: parts.byOwner ?? new Map(),
  byOverride: parts.byOverride ?? new Map(),
});

describe("resolveGroupMembership", () => {
  test("groups everyone who picked the same school", () => {
    const registrations = [
      reg("r1", { schoolId: "s1" }),
      reg("r2", { schoolId: "s1" }),
      reg("r3", { schoolId: "s2" }),
    ];
    const membership = resolveGroupMembership(
      registrations,
      index({ bySchool: new Map([["s1", "g1"], ["s2", "g2"]]) }),
    );

    expect(Object.fromEntries(membership)).toEqual({
      r1: "g1",
      r2: "g1",
      r3: "g2",
    });
  });

  test("an explicit override beats the school", () => {
    const membership = resolveGroupMembership(
      [reg("r1", { schoolId: "s1" })],
      index({
        bySchool: new Map([["s1", "g1"]]),
        byOverride: new Map([["r1", "g-other"]]),
      }),
    );
    expect(membership.get("r1")).toBe("g-other");
  });

  test("a school-less participant joins their guardian's group", () => {
    // The legacy union-find merged on the accompanying-person's phone; this is
    // the same rule with a real key.
    const teacher = reg("r1", { schoolId: "s1", logtoSubject: "teacher" });
    const parent = reg("r2", { guardianSubject: "teacher" });

    const membership = resolveGroupMembership(
      [teacher, parent],
      index({ bySchool: new Map([["s1", "g1"]]) }),
    );

    expect(membership.get("r2")).toBe("g1");
  });

  test("follows a guardian chain", () => {
    const a = reg("r1", { schoolId: "s1", logtoSubject: "a" });
    const b = reg("r2", { logtoSubject: "b", guardianSubject: "a" });
    const c = reg("r3", { logtoSubject: "c", guardianSubject: "b" });

    const membership = resolveGroupMembership(
      [a, b, c],
      index({ bySchool: new Map([["s1", "g1"]]) }),
    );

    expect(membership.get("r3")).toBe("g1");
  });

  test("mutual guardians land in ONE group, not two", () => {
    // A couple who each list the other. They travel together, so they are one
    // party — and it must terminate rather than chase the cycle.
    const a = reg("r1", { logtoSubject: "a", guardianSubject: "b" });
    const b = reg("r2", { logtoSubject: "b", guardianSubject: "a" });

    const membership = resolveGroupMembership(
      [a, b],
      // Only the party owner (smallest id) has a singleton group row.
      index({ byOwner: new Map([["r1", "own1"]]) }),
    );

    expect(membership.get("r1")).toBe("own1");
    expect(membership.get("r2")).toBe("own1");
  });

  test("a school-less travelling party shares one singleton group", () => {
    // Parent → child → parent chains and family clusters collapse to one party.
    const a = reg("r2", { logtoSubject: "a", guardianSubject: "b" });
    const b = reg("r1", { logtoSubject: "b" });
    const c = reg("r3", { logtoSubject: "c", guardianSubject: "b" });

    const membership = resolveGroupMembership(
      [a, b, c],
      index({ byOwner: new Map([["r1", "own1"]]) }),
    );

    expect(membership.get("r1")).toBe("own1");
    expect(membership.get("r2")).toBe("own1");
    expect(membership.get("r3")).toBe("own1");
  });

  test("unrelated school-less participants get separate groups, not a shared bucket", () => {
    // The legacy tool merged every blank-school row into one group, which would
    // room strangers together.
    const membership = resolveGroupMembership(
      [reg("r1"), reg("r2")],
      index({ byOwner: new Map([["r1", "own1"], ["r2", "own2"]]) }),
    );

    expect(membership.get("r1")).toBe("own1");
    expect(membership.get("r2")).toBe("own2");
    expect(membership.get("r1")).not.toBe(membership.get("r2"));
  });

  test("a participant with no group row yet is simply absent", () => {
    const membership = resolveGroupMembership([reg("r1")], index());
    expect(membership.has("r1")).toBe(false);
  });
});

describe("registrationsNeedingSingletonGroup", () => {
  test("only those with no school, no override and no guardian to inherit from", () => {
    const registrations = [
      reg("r1", { schoolId: "s1" }),
      reg("r2", { guardianSubject: "sub-r1" }),
      reg("r3"),
      reg("r4", { logtoSubject: "d" }),
    ];

    const needing = registrationsNeedingSingletonGroup(registrations, {
      bySchool: new Map([["s1", "g1"]]),
      byOverride: new Map(),
    });

    expect(needing.map((row) => row.id)).toEqual(["r3", "r4"]);
  });

  test("one singleton per travelling party, owned by its smallest id", () => {
    // The invariant that stops sync creating groups resolution leaves empty.
    const registrations = [
      reg("r3", { logtoSubject: "c", guardianSubject: "b" }),
      reg("r2", { logtoSubject: "b" }),
      reg("r9"),
    ];

    const needing = registrationsNeedingSingletonGroup(registrations, {
      bySchool: new Map(),
      byOverride: new Map(),
    });

    expect(needing.map((row) => row.id)).toEqual(["r2", "r9"]);
  });

  test("an overridden participant needs no singleton", () => {
    const needing = registrationsNeedingSingletonGroup([reg("r1")], {
      bySchool: new Map(),
      byOverride: new Map([["r1", "g-other"]]),
    });
    expect(needing).toEqual([]);
  });

  test("a guardian pointing outside the event still needs a singleton", () => {
    const needing = registrationsNeedingSingletonGroup(
      [reg("r1", { guardianSubject: "someone-not-registered" })],
      { bySchool: new Map(), byOverride: new Map() },
    );
    expect(needing.map((row) => row.id)).toEqual(["r1"]);
  });
});
