import type { AccommodationGateway, AccountLookupDto } from "@/core/ports";
import type { RegistrationDto } from "@/core/entities";
import type {
  HotelBoardDto,
  HotelDto,
  RegistrationCompletionViewDto,
  SubstituteParticipantResultDto,
  SubstitutionLookupDto,
} from "@/core/entities/accommodation";
import { type ApiClient, unwrap } from "../apiClient";
import { fetchParticipantList, toOperationalView } from "./participant-list";

/**
 * Reshapes one raw `{ group, members, placement }[] + { room, occupants }[]`
 * board entry (what `GET .../accommodation/board` and
 * `GET .../hotels/:eventHotelId/board` actually return) into the flat
 * `HotelBoardDto` the port promises. The raw shape carries full `Registration`
 * rows per member and no hotel display name — see `HotelBoardDto`'s doc
 * comments for what's deliberately dropped.
 */
function toHotelBoardDto(raw: {
  eventHotelId: string;
  hotelId: string;
  name: string;
  capacity: number | null;
  groups: {
    group: { id: string; name: string };
    members: { id: string; participationRole: string }[];
    placement: { source: string; pinned: boolean };
  }[];
  rooms: {
    room: { id: string; label: string; capacity: number | null };
    occupants: { registrationId: string }[];
  }[];
}): HotelBoardDto {
  return {
    eventHotelId: raw.eventHotelId,
    hotelId: raw.hotelId,
    name: raw.name,
    capacity: raw.capacity,
    groups: raw.groups.map((entry) => {
      const mappedMembers = entry.members.map((member) => ({
        registrationId: member.id,
        participationRole: member.participationRole,
      }));
      return {
        group: {
          id: entry.group.id,
          name: entry.group.name,
          members: mappedMembers,
        },
        members: mappedMembers,
        placement: {
          source: entry.placement.source,
          pinned: entry.placement.pinned,
        },
      };
    }),
    rooms: raw.rooms.map((entry) => ({
      id: entry.room.id,
      label: entry.room.label,
      capacity: entry.room.capacity,
      occupants: entry.occupants.map((occupant) => ({
        registrationId: occupant.registrationId,
      })),
    })),
  };
}

/**
 * The wire also carries `createdAt`/`updatedAt`, which no screen uses — map
 * explicitly rather than widen `HotelDto`.
 */
function toHotelDto(hotel: {
  id: string;
  name: string;
  shortName: string | null;
  address: string | null;
}): HotelDto {
  return {
    id: hotel.id,
    name: hotel.name,
    shortName: hotel.shortName,
    address: hotel.address,
  };
}

export function createAccommodationGateway(api: ApiClient): AccommodationGateway {
  return {
    async listParticipants(eventId) {
      const res = await fetchParticipantList(api, eventId);
      return toOperationalView(
        res.participants,
        eventId,
        res.historicalSubstitutions ?? [],
      );
    },
    async listHotels() {
      const { hotels } = await unwrap(api.hotels.$get());
      return hotels.map(toHotelDto);
    },
    async createHotel(input) {
      return toHotelDto((await unwrap(api.hotels.$post({ json: input }))).hotel);
    },
    async updateHotel(hotelId, input) {
      return toHotelDto(
        (
          await unwrap(
            api.hotels[":hotelId"].$patch({ param: { hotelId }, json: input }),
          )
        ).hotel,
      );
    },
    async listEventHotels(eventId) {
      return (
        await unwrap(api.events[":eventId"].hotels.$get({ param: { eventId } }))
      ).eventHotels;
    },
    async addEventHotel(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"].hotels.$post({ param: { eventId }, json: input }),
        )
      ).eventHotel;
    },
    async updateEventHotel(eventId, eventHotelId, input) {
      return (
        await unwrap(
          api.events[":eventId"].hotels[":eventHotelId"].$patch({
            param: { eventId, eventHotelId },
            json: input,
          }),
        )
      ).eventHotel;
    },
    async removeEventHotel(eventId, eventHotelId) {
      await unwrap(
        api.events[":eventId"].hotels[":eventHotelId"].$delete({
          param: { eventId, eventHotelId },
        }),
      );
    },
    async copyEventHotels(eventId, sourceEventId) {
      return (
        await unwrap(
          api.events[":eventId"].hotels["copy-from"][":sourceEventId"].$post({
            param: { eventId, sourceEventId },
          }),
        )
      ).copied;
    },
    async listBuses(eventId) {
      return (
        await unwrap(api.events[":eventId"].buses.$get({ param: { eventId } }))
      ).buses;
    },
    async createBus(eventId, input) {
      return (
        await unwrap(
          api.events[":eventId"].buses.$post({ param: { eventId }, json: input }),
        )
      ).bus;
    },
    async updateBus(eventId, busId, input) {
      return (
        await unwrap(
          api.events[":eventId"].buses[":busId"].$patch({
            param: { eventId, busId },
            json: input,
          }),
        )
      ).bus;
    },
    async deleteBus(eventId, busId) {
      await unwrap(
        api.events[":eventId"].buses[":busId"].$delete({ param: { eventId, busId } }),
      );
    },
    async setBusEscorts(eventId, busId, subjects, grantRole) {
      return (
        await unwrap(
          api.events[":eventId"].buses[":busId"].escorts.$put({
            param: { eventId, busId },
            json: { subjects, grantRole },
          }),
        )
      ).bus;
    },
    async assignBusMany(eventId, registrationIds, busId) {
      await unwrap(
        api.events[":eventId"]["bus-assignments"].$patch({
          param: { eventId },
          json: { registrationIds, busId, pinned: true },
        }),
      );
    },
    async listTravelGroups(eventId) {
      return (
        await unwrap(
          api.events[":eventId"]["travel-groups"].$get({ param: { eventId } }),
        )
      ).travelGroups.map(({ group, members }) => ({
        id: group.id,
        name: group.name,
        members: members.map((member) => ({
          registrationId: member.id,
          participationRole: member.participationRole,
        })),
      }));
    },
    async listBoard(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].accommodation.board.$get({ param: { eventId } }),
        )
      ).board.map(toHotelBoardDto);
    },
    async getHotelBoard(eventId, eventHotelId) {
      const { board } = await unwrap(
        api.events[":eventId"].hotels[":eventHotelId"].board.$get({
          param: { eventId, eventHotelId },
        }),
      );
      if (board.length === 0) {
        throw new Error(`Hotel board not found for eventHotelId: ${eventHotelId}`);
      }
      return toHotelBoardDto(board[0]);
    },
    async listRooms(eventId, eventHotelId) {
      return (
        await unwrap(
          api.events[":eventId"].hotels[":eventHotelId"].rooms.$get({
            param: { eventId, eventHotelId },
          }),
        )
      ).rooms;
    },
    async createRoom(eventId, eventHotelId, label) {
      return (
        await unwrap(
          api.events[":eventId"].hotels[":eventHotelId"].rooms.$post({
            param: { eventId, eventHotelId },
            json: { label },
          }),
        )
      ).room;
    },
    async deleteRoom(roomId) {
      await unwrap(api.rooms[":roomId"].$delete({ param: { roomId } }));
    },
    async setRoomOccupants(roomId, registrationIds) {
      return (
        await unwrap(
          api.rooms[":roomId"].occupants.$put({
            param: { roomId },
            json: { registrationIds },
          }),
        )
      ).result;
    },
    async setArrivalStatus(eventId, registrationId, status) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].arrival.$post({
            param: { eventId, registrationId },
            json: { status },
          }),
        )
      ).logistics;
    },
    async setBoarding(eventId, registrationId, boarded) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].boarding.$post({
            param: { eventId, registrationId },
            json: { boarded },
          }),
        )
      ).logistics;
    },
    async markNotBoardedMany(eventId, registrationIds) {
      return (
        await unwrap(
          api.events[":eventId"].boarding["not-boarded"].$post({
            param: { eventId },
            json: { registrationIds },
          }),
        )
      ).logistics;
    },
    async boardingChanges(eventId, since) {
      return unwrap(
        api.events[":eventId"].boarding.changes.$get({
          param: { eventId },
          query: since ? { since } : {},
        }),
      );
    },
    async registryChanges(eventId, since) {
      return unwrap(
        api.events[":eventId"].registry.changes.$get({
          param: { eventId },
          query: since ? { since } : {},
        }),
      );
    },
    async setAttendanceIntent(eventId, registrationId, willAttend) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"][
            "attendance-intent"
          ].$patch({
            param: { eventId, registrationId },
            json: { willAttend },
          }),
        )
      ).logistics;
    },
    async setCallStatus(eventId, registrationId, callStatus) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"][
            "call-status"
          ].$patch({
            param: { eventId, registrationId },
            json: { callStatus },
          }),
        )
      ).logistics;
    },
    async setLogisticsCallStatus(eventId, registrationId, callStatus) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"][
            "logistics-call-status"
          ].$patch({
            param: { eventId, registrationId },
            json: { callStatus },
          }),
        )
      ).logistics;
    },
    async setCoachNotComing(eventId, registrationId, input) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"][
            "not-coming"
          ].$post({
            param: { eventId, registrationId },
            json: input,
          }),
        )
      ).logistics;
    },
    async setStaffNote(eventId, registrationId, note) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].note.$patch({
            param: { eventId, registrationId },
            json: { note },
          }),
        )
      ).logistics;
    },
    async setTravelGroupNote(eventId, travelGroupId, note) {
      await unwrap(
        api.events[":eventId"]["travel-groups"][":travelGroupId"].note.$patch({
          param: { eventId, travelGroupId },
          json: { note },
        }),
      );
    },
    async setPayment(eventId, registrationId, input) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].payment.$patch({
            param: { eventId, registrationId },
            json: input,
          }),
        )
      ).payment;
    },
    async lookupAccount(eventId, identifier) {
      return (await unwrap(
        api.events[":eventId"].participants.lookup.$post({
          param: { eventId },
          json: identifier,
        }),
      )) as AccountLookupDto;
    },
    async createParticipant(eventId, input) {
      return (await unwrap(
        api.events[":eventId"].participants.$post({
          param: { eventId },
          json: input,
        }),
      )) as { registration: RegistrationDto; accountCreated: boolean };
    },
    async findNewcomer(eventId, query) {
      return (await unwrap(
        api.events[":eventId"].substitution.lookup.$post({
          param: { eventId },
          json: { query },
        }),
      )) as SubstitutionLookupDto;
    },
    async substituteParticipant(eventId, sourceRegistrationId, input) {
      return (await unwrap(
        api.events[":eventId"].participants[":registrationId"].substitute.$post({
          param: { eventId, registrationId: sourceRegistrationId },
          json: input,
        }),
      )) as SubstituteParticipantResultDto;
    },
    async getCompletion(eventId, registrationId) {
      return (await unwrap(
        api.events[":eventId"].participants[":registrationId"].completion.$get({
          param: { eventId, registrationId },
        }),
      )) as RegistrationCompletionViewDto;
    },
    async completeRegistration(eventId, registrationId, input) {
      return (
        await unwrap(
          api.events[":eventId"].participants[":registrationId"].completion.$put({
            param: { eventId, registrationId },
            json: input,
          }),
        )
      ).registration as RegistrationDto;
    },
    async movePlacement(eventId, travelGroupId, input) {
      await unwrap(
        api.events[":eventId"].accommodation.placements[":travelGroupId"].$patch({
          param: { eventId, travelGroupId },
          json: input,
        }),
      );
    },
    async unplaceGroup(eventId, travelGroupId) {
      await unwrap(
        api.events[":eventId"].accommodation.placements[":travelGroupId"].$delete({
          param: { eventId, travelGroupId },
        }),
      );
    },
    async splitTravelGroup(eventId, travelGroupId, input) {
      const { travelGroup } = await unwrap(
        api.events[":eventId"]["travel-groups"][":travelGroupId"].split.$post({
          param: { eventId, travelGroupId },
          json: input,
        }),
      );
      return { id: travelGroup.id, name: travelGroup.name };
    },
    async assignTravelGroup(eventId, registrationId, travelGroupId) {
      await unwrap(
        api.events[":eventId"].participants[":registrationId"]["travel-group"].$patch({
          param: { eventId, registrationId },
          json: { travelGroupId },
        }),
      );
    },
    async createPlacementRun(eventId, params) {
      return (
        await unwrap(
          api.events[":eventId"].accommodation["placement-runs"].$post({
            param: { eventId },
            json: params,
          }),
        )
      ).run;
    },
    async commitPlacementRun(eventId, runId) {
      await unwrap(
        api.events[":eventId"].accommodation["placement-runs"][":runId"].commit.$post(
          { param: { eventId, runId } },
        ),
      );
    },
    async discardPlacementRun(eventId, runId) {
      await unwrap(
        api.events[":eventId"].accommodation["placement-runs"][":runId"].discard.$post(
          { param: { eventId, runId } },
        ),
      );
    },
    async listPlacementRuns(eventId) {
      return (
        await unwrap(
          api.events[":eventId"].accommodation["placement-runs"].$get({
            param: { eventId },
          }),
        )
      ).runs;
    },
  };
}
