/**
 * Every permission the service checks, named `<module>:<function>`
 * (ADR 0001, `backend/docs/permissions-plan.md` §2). `<module>:admin` is the
 * whole module; any other function is one job inside it. `service:*` are the
 * machine-to-machine permissions. `backend/docs/logto-setup.md` lists exactly
 * these.
 */
export const PERMISSIONS = [
  "events:admin",
  "events:delete",
  "system:admin",
  "accommodation:admin",
  "accommodation:rooms",
  "accommodation:arrivals",
  "logistics:admin",
  "logistics:boarding",
  "scoring:admin",
  "scoring:jury",
  "scoring:coordinator",
  "scoring:turn-in",
  "scoring:certificates",
  "schedule:admin",
  "service:read-registrations",
  "service:read-scores",
  "service:read-accommodation",
  "service:ingest-scores",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Permissions held by backoffice staff (every one except `service:*`). */
export const STAFF_PERMISSIONS = PERMISSIONS.filter(
  (permission): permission is Exclude<Permission, `service:${string}`> =>
    !permission.startsWith("service:"),
);

/**
 * The permissions that make someone Staff: every staff permission except
 * `scoring:jury`, which on its own is only a juror.
 */
export const STAFF_MAKING_PERMISSIONS = STAFF_PERMISSIONS.filter(
  (permission) => permission !== "scoring:jury",
);

/**
 * Whether someone holding `scopes` may give or take a role carrying
 * `permission`: one they hold, or a function inside a module they administer
 * (`scoring:admin` covers `scoring:jury`). `events:delete` and the `service:*`
 * permissions only their own holders pass on.
 */
export function canGrantPermission(
  scopes: readonly string[],
  permission: string,
): boolean {
  if (scopes.includes(permission)) return true;
  if (permission === "events:delete" || permission.startsWith("service:")) {
    return false;
  }
  const module = permission.split(":")[0];
  return scopes.includes(`${module}:admin`);
}

/** A principal's granted scopes — all `isStaff`/`isJuror` need. */
interface HasScopes {
  scopes: readonly string[];
}

/**
 * Staff: holds at least one backoffice permission other than only
 * `scoring:jury`. Staff read the whole Schedule, hidden entries included.
 */
export function isStaff(principal: HasScopes): boolean {
  return principal.scopes.some((scope) =>
    (STAFF_MAKING_PERMISSIONS as readonly string[]).includes(scope),
  );
}

/** A juror: `scoring:jury` and nothing else that makes them Staff. */
export function isJuror(principal: HasScopes): boolean {
  return principal.scopes.includes("scoring:jury") && !isStaff(principal);
}
