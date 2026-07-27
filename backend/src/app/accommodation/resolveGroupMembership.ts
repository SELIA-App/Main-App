/**
 * Decides which travel group each registration belongs to.
 *
 * Pure and separately tested, because it is the load-bearing rule of the whole
 * module: membership is **derived**, never stored (see
 * docs/accommodation-phase0.md §2.3), so this function is the single definition
 * of "who is in a group".
 *
 * Priority, highest first:
 *  1. An explicit override — the one documented escape hatch.
 *  2. The participant's school.
 *  3. The group of whoever they are travelling with, reached through
 *     `guardianSubject`. This is the legacy union-find's accompanying-phone merge,
 *     restated with a real key instead of a normalised phone string.
 *  4. A singleton group — never a shared "no school" bucket, which would put
 *     strangers in a room together.
 *
 * Rules 3 and 4 are computed together, over **connected components** of the
 * guardian graph rather than by walking each chain independently. That is what
 * makes mutual guardians (a couple who each list the other — perfectly ordinary
 * data) resolve to one group instead of two, and it is why
 * {@link resolveGroupMembership} and {@link registrationsNeedingSingletonGroup}
 * share this computation: if they each derived it their own way they could
 * disagree, creating groups nobody is in.
 */

export interface GroupableRegistration {
  id: string;
  logtoSubject: string;
  schoolId: string | null;
  guardianSubject: string | null;
}

export interface GroupIndex {
  /** schoolId → travelGroupId, for materialised school groups. */
  bySchool: Map<string, string>;
  /** ownerRegistrationId → travelGroupId, for materialised singleton groups. */
  byOwner: Map<string, string>;
  /** registrationId → travelGroupId, for explicit overrides. */
  byOverride: Map<string, string>;
}

/** Where a registration's group comes from, before group rows are looked up. */
type Placement =
  | { kind: "override"; travelGroupId: string }
  | { kind: "school"; schoolId: string }
  /** Belongs to the singleton group owned by `ownerId` (possibly itself). */
  | { kind: "singleton"; ownerId: string };

interface Component {
  members: GroupableRegistration[];
  /** A school reached through the component's guardian links, if any. */
  schoolId: string | null;
  /** An override reached through the component's guardian links, if any. */
  travelGroupId: string | null;
  /** The member that owns the component's singleton group (smallest id). */
  ownerId: string;
}

/**
 * Connected components over guardian links, treated as **undirected**: if A says
 * they travel with B, A and B are one party regardless of which of them recorded
 * it. A component that touches a school (or an override) inherits it.
 */
function componentsOf(
  registrations: GroupableRegistration[],
  index: Pick<GroupIndex, "bySchool" | "byOverride">,
): Map<string, Component> {
  const bySubject = new Map(registrations.map((row) => [row.logtoSubject, row]));
  const parent = new Map<string, string>();

  const find = (id: string): string => {
    let root = id;
    while ((parent.get(root) ?? root) !== root) root = parent.get(root) as string;
    // Path-compress so repeated lookups stay cheap.
    let walk = id;
    while ((parent.get(walk) ?? walk) !== walk) {
      const next = parent.get(walk) as string;
      parent.set(walk, root);
      walk = next;
    }
    return root;
  };
  const union = (a: string, b: string): void => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA === rootB) return;
    // Smaller id wins, so the component's identity is stable across runs.
    if (rootA < rootB) parent.set(rootB, rootA);
    else parent.set(rootA, rootB);
  };

  for (const registration of registrations) parent.set(registration.id, registration.id);

  // Deterministic edge order — the result must not depend on input ordering.
  for (const registration of [...registrations].sort((a, b) =>
    a.id.localeCompare(b.id),
  )) {
    if (!registration.guardianSubject) continue;
    const guardian = bySubject.get(registration.guardianSubject);
    if (!guardian || guardian.id === registration.id) continue;
    union(registration.id, guardian.id);
  }

  const components = new Map<string, Component>();
  for (const registration of [...registrations].sort((a, b) =>
    a.id.localeCompare(b.id),
  )) {
    const root = find(registration.id);
    const component =
      components.get(root) ??
      ({
        members: [],
        schoolId: null,
        travelGroupId: null,
        ownerId: registration.id,
      } satisfies Component);

    component.members.push(registration);
    if (registration.id < component.ownerId) component.ownerId = registration.id;

    // First school / override in id order wins, so a mixed component is stable.
    if (component.travelGroupId === null) {
      const override = index.byOverride.get(registration.id);
      if (override) component.travelGroupId = override;
    }
    if (
      component.schoolId === null &&
      registration.schoolId &&
      index.bySchool.has(registration.schoolId)
    ) {
      component.schoolId = registration.schoolId;
    }

    components.set(root, component);
  }

  return components;
}

/** Resolves each registration to where its group comes from. */
function placementsOf(
  registrations: GroupableRegistration[],
  index: Pick<GroupIndex, "bySchool" | "byOverride">,
): Map<string, Placement> {
  const components = componentsOf(registrations, index);
  const placements = new Map<string, Placement>();

  for (const component of components.values()) {
    for (const member of component.members) {
      // A registration's OWN override or school always outranks the component's.
      const ownOverride = index.byOverride.get(member.id);
      if (ownOverride) {
        placements.set(member.id, {
          kind: "override",
          travelGroupId: ownOverride,
        });
        continue;
      }
      if (member.schoolId && index.bySchool.has(member.schoolId)) {
        placements.set(member.id, { kind: "school", schoolId: member.schoolId });
        continue;
      }
      // Otherwise inherit from the party they travel with.
      if (component.travelGroupId) {
        placements.set(member.id, {
          kind: "override",
          travelGroupId: component.travelGroupId,
        });
        continue;
      }
      if (component.schoolId) {
        placements.set(member.id, {
          kind: "school",
          schoolId: component.schoolId,
        });
        continue;
      }
      placements.set(member.id, {
        kind: "singleton",
        ownerId: component.ownerId,
      });
    }
  }

  return placements;
}

/**
 * Returns registrationId → travelGroupId. A registration is absent from the map
 * only when no group row exists for it yet (i.e. the caller skipped
 * `syncTravelGroupsFn`) — callers should treat that as "ungrouped", not crash.
 */
export function resolveGroupMembership(
  registrations: GroupableRegistration[],
  index: GroupIndex,
): Map<string, string> {
  const placements = placementsOf(registrations, index);
  const membership = new Map<string, string>();

  for (const [registrationId, placement] of placements) {
    const groupId =
      placement.kind === "override"
        ? placement.travelGroupId
        : placement.kind === "school"
          ? index.bySchool.get(placement.schoolId)
          : index.byOwner.get(placement.ownerId);
    if (groupId) membership.set(registrationId, groupId);
  }

  return membership;
}

/**
 * Which registrations need a **singleton** group created for them. Exactly one
 * per travelling party with no school and no override — the party's owner — so
 * the sync step never creates a group that resolution then leaves empty.
 */
export function registrationsNeedingSingletonGroup(
  registrations: GroupableRegistration[],
  index: Pick<GroupIndex, "bySchool" | "byOverride">,
): GroupableRegistration[] {
  const placements = placementsOf(registrations, index);
  const byId = new Map(registrations.map((row) => [row.id, row]));

  const owners = new Set<string>();
  for (const placement of placements.values()) {
    if (placement.kind === "singleton") owners.add(placement.ownerId);
  }

  return [...owners]
    .sort((a, b) => a.localeCompare(b))
    .flatMap((ownerId) => {
      const registration = byId.get(ownerId);
      return registration ? [registration] : [];
    });
}
