import type { Principal } from "@/core/entities";

const has = (p: Principal | undefined, scope: string): boolean =>
  p?.scopes.includes(scope) ?? false;

/** Admin: inventory, placement runs, moving groups between hotels. */
export const canManageAccommodation = (p: Principal | undefined): boolean =>
  has(p, "manage:accommodation");

/** Hotel desk: rooms, occupancy, accommodation payment. */
export const canManageRooms = (p: Principal | undefined): boolean =>
  has(p, "manage:accommodation:rooms");

/** Bus: boarding stamps and transport payment. */
export const canManageBoarding = (p: Principal | undefined): boolean =>
  has(p, "manage:boarding");

/** Admissioner desk: arrivals and badges. */
export const canManageArrivals = (p: Principal | undefined): boolean =>
  has(p, "manage:arrivals");

/** Any operational role may enter the module. */
export const canSeeAccommodation = (p: Principal | undefined): boolean =>
  canManageAccommodation(p) ||
  canManageRooms(p) ||
  canManageBoarding(p) ||
  canManageArrivals(p);
