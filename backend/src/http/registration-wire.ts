import type {
  HotelGroupsView,
  TravelGroupWithMembers,
} from "../app/accommodation/travelGroupFns";
import { toRegistrationResponse, type RegistrationResponse } from "../core";

/**
 * `T` with its `members` as flat wire registrations, keeping the key order
 * (a homomorphic mapped type), so the published API types stay as they were.
 */
type FlatMembers<T> = {
  [K in keyof T]: K extends "members" ? RegistrationResponse[] : T[K];
};

const flatMembers = <T extends { members: TravelGroupWithMembers["members"] }>(
  entry: T,
) =>
  ({
    ...entry,
    members: entry.members.map(toRegistrationResponse),
  }) as FlatMembers<T>;

/**
 * Read models that carry whole registrations go over the wire with the
 * registrations flat (see `toRegistrationResponse`): the one place the
 * accommodation routes do that.
 */
export function travelGroupsResponse(groups: TravelGroupWithMembers[]) {
  return groups.map(flatMembers);
}

export function hotelBoardResponse(views: HotelGroupsView[]) {
  return views.map((view) => ({
    ...view,
    groups: view.groups.map(flatMembers),
  })) as {
    [K in keyof HotelGroupsView]: K extends "groups"
      ? FlatMembers<HotelGroupsView["groups"][number]>[]
      : HotelGroupsView[K];
  }[];
}
