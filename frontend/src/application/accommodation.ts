import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  deriveArrivalStatus,
  type ArrivalStatus,
  type CallStatus,
  type OperationalParticipantDto,
  type OperationalViewDto,
  type PaymentStatus,
} from "@/core/entities/accommodation";
import type {
  AccommodationType,
  BoardingChangeDto,
  RegistryChangeDto,
  TransportationType,
} from "@/core/entities";
import type {
  BusInput,
  EventHotelInput,
  HotelInput,
  RegistrationCompletionInput,
  SubstituteParticipantInput,
} from "@/core/entities/accommodation";
import type {
  DeskParticipantInput,
  OperationalParticipantLogistics,
} from "@/core/ports";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import {
  useLiveChanges,
  type LiveChangeOptions,
  type LiveStatus,
} from "./liveChanges";
import { useMe } from "./me";
import {
  canManageAccommodation,
  canManageBoarding,
} from "@/ui/components/accommodation/scopes";
import { qk } from "./queryKeys";

/**
 * Surface a failed write immediately. These screens patch the cache
 * optimistically-looking (see {@link patchRow}'s doc) from the mutation
 * response, so a failure that goes unreported leaves the row showing its old
 * value while the operator believes the write went through — on an arrivals
 * desk that means staff think someone is checked in when they are not.
 * Mirrors the toast convention used across the console.
 */
function reportMutationError(error: unknown): void {
  toast.error(
    error instanceof ApiError ? error.message : "Действието не бе изпълнено. Опитайте отново.",
  );
}

export function useOperationalParticipants(eventId: string) {
  return useQuery({
    queryKey: qk.accommodationParticipants(eventId),
    queryFn: () => gateways.accommodation.listParticipants(eventId),
    enabled: Boolean(eventId),
  });
}

/**
 * One event's hotel, shaped for nav/board/room-manager consumers regardless of
 * which path (admin or derived) produced it.
 *
 * `capacity` is only known on the admin path (it comes straight off
 * `EventHotelDto`). The derived path (see {@link useEventHotels}) has no
 * source for it at all, so it is `undefined` there rather than a guessed
 * value — check for that instead of assuming a number.
 */
export interface EventHotelSummary {
  id: string;
  hotelId: string;
  name: string;
  capacity: number | null | undefined;
  /** Display order; like `capacity`, only known on the admin path. */
  position: number | undefined;
}

/**
 * The event's hotels, each already carrying its display name.
 *
 * Scope-aware because there is no operational-scoped endpoint that lists an
 * event's hotels: both `GET /hotels` and `GET /events/:eventId/hotels`
 * (backend/src/http/routes/accommodation-routes.ts) require
 * `accommodation:admin` (the catalog also `system:admin`). A hotel-desk/bus/registry principal
 * (holding one of the other three operational scopes) would get a 403 from
 * both and see an empty hotel menu, even though their own per-hotel
 * board/room endpoints work fine.
 *
 * - Admin (`accommodation:admin`): unchanged — join the two admin endpoints
 *   for names. This is the authoritative source and the only one that
 *   includes hotels with zero participants.
 * - Everyone else: reconstruct the hotel list from the shared participants
 *   projection (`GET /events/:eventId/accommodation/participants`, readable by
 *   any operational scope) they already need for their own screens — collect
 *   the distinct non-null `row.hotel` values. This necessarily omits hotels
 *   with no participants yet and can't know `capacity`, but it is the only
 *   cross-role source of hotel identity that exists today.
 *
 * The admin-only endpoints are gated with `enabled`, not try/catch — firing
 * them and swallowing the 403 would be the same bug this hook exists to fix.
 * Do not "simplify" this back into a single unconditional fetch: for three of
 * the four operational roles, that fetch 403s.
 */
export function useEventHotels(eventId: string, enabled = true): {
  data: EventHotelSummary[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
} {
  const me = useMe(enabled);
  const isAdmin = canManageAccommodation(me.data);
  // Only decide once the principal is known — before that we can't tell which
  // of the two paths below is even safe to fire.
  const knowsRole = enabled && me.isSuccess;

  const catalog = useQuery({
    queryKey: qk.hotelCatalog,
    queryFn: () => gateways.accommodation.listHotels(),
    staleTime: 5 * 60_000, // The catalog changes rarely.
    enabled: knowsRole && isAdmin,
  });

  const adminEventHotels = useQuery({
    queryKey: qk.eventHotels(eventId),
    queryFn: async () => {
      // The catalog query is `enabled` alongside this one below, so if it has
      // failed we surface that failure here rather than silently falling back
      // to raw ids for every row and leaving the caller none the wiser.
      if (catalog.isError) throw catalog.error;
      const eventHotels = await gateways.accommodation.listEventHotels(eventId);
      const names = new Map(
        (catalog.data ?? []).map((h) => [h.id, h.name] as const),
      );
      return eventHotels.map(
        (eh): EventHotelSummary => ({
          id: eh.id,
          hotelId: eh.hotelId,
          // Fall back to the id so a catalog miss is visible, never blank.
          name: names.get(eh.hotelId) ?? eh.hotelId,
          capacity: eh.capacity,
          position: eh.position,
        }),
      );
    },
    // Wait for the catalog to settle (success OR error) before running —
    // otherwise a catalog failure would leave this query `enabled: false`
    // forever, stuck in `isLoading` with no error ever surfacing.
    enabled:
      knowsRole && isAdmin && Boolean(eventId) && (catalog.isSuccess || catalog.isError),
  });

  // Non-admin path: the same query the operational screens themselves use
  // (shared cache key), so this rarely fires a fetch of its own — it mostly
  // reads what a sibling screen already loaded.
  const participants = useQuery({
    queryKey: qk.accommodationParticipants(eventId),
    queryFn: () => gateways.accommodation.listParticipants(eventId),
    enabled: knowsRole && !isAdmin && Boolean(eventId),
  });

  const derivedHotels = useMemo<EventHotelSummary[] | undefined>(() => {
    if (!participants.data) return undefined;
    const byEventHotelId = new Map<string, EventHotelSummary>();
    for (const row of participants.data.participants) {
      if (!row.hotel || byEventHotelId.has(row.hotel.eventHotelId)) continue;
      byEventHotelId.set(row.hotel.eventHotelId, {
        id: row.hotel.eventHotelId,
        hotelId: row.hotel.hotelId,
        name: row.hotel.name,
        // The projection carries no capacity — leave it unknown, don't fake it.
        capacity: undefined,
        position: undefined,
      });
    }
    return [...byEventHotelId.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "bg"),
    );
  }, [participants.data]);

  if (isAdmin) {
    return {
      data: adminEventHotels.data,
      isLoading: adminEventHotels.isLoading,
      isError: adminEventHotels.isError,
      error: adminEventHotels.error,
    };
  }

  return {
    data: derivedHotels,
    isLoading: participants.isLoading,
    isError: participants.isError,
    error: participants.error,
  };
}

/**
 * One event's coach, shaped identically regardless of which path (admin or
 * derived) produced it. `capacity` is only known on the admin path — see
 * {@link EventHotelSummary}'s doc for why the derived path leaves it
 * `undefined` rather than guessing.
 */
export interface BusSummary {
  id: string;
  name: string;
  capacity: number | null | undefined;
}

/**
 * The event's coaches, scope-aware for the same reason {@link useEventHotels}
 * is: `GET /events/:eventId/buses`
 * (backend/src/http/routes/accommodation-routes.ts) requires
 * `logistics:admin` (every coach) or `logistics:boarding` (their own coach).
 * The Registry (`accommodation:arrivals`,
 * the scope the registry desk is actually built for) would get a 403 and see
 * an empty coach menu, even though the legacy screen always had this filter.
 *
 * - Logistics (`logistics:admin|boarding`): keep the authoritative endpoint — it's
 *   the only source that includes a coach with nobody assigned to it yet.
 * - Everyone else: derive the distinct `{ id, name }` pairs from the shared
 *   participants projection they already load for their own screens
 *   (`OperationalParticipantDto.bus`). This can't know `capacity` and omits
 *   a coach with zero passengers, but it's the only cross-role source of
 *   coach identity that exists today.
 *
 * The admin-only endpoint is gated with `enabled`, never fired-and-caught —
 * doing that would reproduce the exact 403 this hook exists to avoid.
 */
export function useBuses(eventId: string): {
  data: BusSummary[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
} {
  const me = useMe();
  // An escort reads it too, and gets only the coach they escort.
  const isAdmin = canManageBoarding(me.data);
  const knowsRole = me.isSuccess;

  const adminBuses = useQuery({
    queryKey: qk.buses(eventId),
    queryFn: () => gateways.accommodation.listBuses(eventId),
    enabled: knowsRole && isAdmin && Boolean(eventId),
  });

  // Non-admin path: the same query the operational screens themselves use
  // (shared cache key), so this rarely fires a fetch of its own.
  const participants = useQuery({
    queryKey: qk.accommodationParticipants(eventId),
    queryFn: () => gateways.accommodation.listParticipants(eventId),
    enabled: knowsRole && !isAdmin && Boolean(eventId),
  });

  const derivedBuses = useMemo<BusSummary[] | undefined>(() => {
    if (!participants.data) return undefined;
    const byId = new Map<string, BusSummary>();
    for (const row of participants.data.participants) {
      if (!row.bus || byId.has(row.bus.id)) continue;
      // The projection carries no capacity — leave it unknown, don't fake it.
      byId.set(row.bus.id, { id: row.bus.id, name: row.bus.name, capacity: undefined });
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "bg"));
  }, [participants.data]);

  if (isAdmin) {
    return {
      data: adminBuses.data?.map(
        (b): BusSummary => ({ id: b.id, name: b.name, capacity: b.capacity }),
      ),
      isLoading: adminBuses.isLoading,
      isError: adminBuses.isError,
      error: adminBuses.error,
    };
  }

  return {
    data: derivedBuses,
    isLoading: participants.isLoading,
    isError: participants.isError,
    error: participants.error,
  };
}

/**
 * Patch one row in the cached projection.
 *
 * These are high-frequency, one-row-at-a-time screens: a desk processing 500
 * people must not refetch 500 times. Every presence/payment endpoint returns the
 * updated block, so we write it into the cache instead of invalidating.
 *
 * `totals` is recomputed from the patched rows, because the chips above the
 * table must move when a row does.
 */
function patchRow(
  qc: QueryClient,
  eventId: string,
  registrationId: string,
  update: (row: OperationalViewDto["participants"][number]) => OperationalViewDto["participants"][number],
): void {
  qc.setQueryData<OperationalViewDto>(
    qk.accommodationParticipants(eventId),
    (prev) => {
      if (!prev) return prev;
      const participants = prev.participants.map((row) =>
        row.registration.id === registrationId ? update(row) : row,
      );
      return {
        ...prev,
        participants,
        totals: recomputeTotals(participants, prev.totals),
      };
    },
  );
}

/**
 * Recompute the chip counts the mutations can move. `needAccommodation` and
 * `organisedTransport` depend on registration fields these screens never write,
 * so they are carried over from the server's own count.
 */
function recomputeTotals(
  participants: OperationalViewDto["participants"],
  previous: OperationalViewDto["totals"],
): OperationalViewDto["totals"] {
  return {
    ...previous,
    total: participants.length,
    willAttend: participants.filter((p) => p.logistics.willAttend).length,
    notComing: participants.filter((p) => !p.logistics.willAttend).length,
    boarded: participants.filter((p) => p.logistics.boardedAt !== null).length,
    arrived: participants.filter((p) => p.logistics.arrivedAt !== null).length,
    badgesIssued: participants.filter((p) => p.logistics.badgeIssuedAt !== null)
      .length,
  };
}

/**
 * Fold a mutation's returned raw facts into a row's `logistics`, re-deriving the
 * status.
 *
 * The presence endpoints return `ParticipantLogistics` WITHOUT a `status` field
 * (Task 1 correction #8), so the projected status has to be recomputed here from
 * the facts the server just confirmed. `deriveArrivalStatus` is the single
 * sanctioned place for that — do not inline the ordering.
 */
function foldLogistics(
  raw: OperationalParticipantLogistics,
): OperationalParticipantDto["logistics"] {
  return {
    willAttend: raw.willAttend,
    boardedAt: raw.boardedAt,
    arrivedAt: raw.arrivedAt,
    badgeIssuedAt: raw.badgeIssuedAt,
    status: deriveArrivalStatus(raw),
    callStatus: raw.callStatus,
    logisticsCallStatus: raw.logisticsCallStatus,
    note: raw.note,
  };
}

export function useSetArrivalStatus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; status: ArrivalStatus }) =>
      gateways.accommodation.setArrivalStatus(
        eventId,
        vars.registrationId,
        vars.status,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/**
 * The inline transport-type select (Участници): `PATCH /registrations/:id`
 * with just `transportationType`. Switching to personal takes the participant
 * off their coach on the server, so the cached row drops its bus too.
 */
export function useSetTransportationType(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      registrationId: string;
      transportationType: TransportationType | null;
    }) =>
      gateways.registrations.adminUpdate(vars.registrationId, {
        transportationType: vars.transportationType,
      }),
    onSuccess: (registration) => {
      patchRow(qc, eventId, registration.id, (row) => ({
        ...row,
        registration: {
          ...row.registration,
          transportationType: registration.transportationType,
        },
        bus: registration.transportationType === "personal" ? null : row.bus,
      }));
      qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    },
    onError: reportMutationError,
  });
}

/**
 * The НАСТАНЯВАНЕ select on Участници. Own accommodation takes the participant
 * out of their room server-side, so the cached row drops it too; the hotel
 * comes from the travel group and stays.
 */
export function useSetAccommodationType(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      registrationId: string;
      accommodationType: AccommodationType | null;
    }) =>
      gateways.registrations.adminUpdate(vars.registrationId, {
        accommodationType: vars.accommodationType,
      }),
    onSuccess: (registration) => {
      patchRow(qc, eventId, registration.id, (row) => ({
        ...row,
        registration: {
          ...row.registration,
          accommodationType: registration.accommodationType,
        },
        room: registration.accommodationType === "personal" ? null : row.room,
      }));
      qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    },
    onError: reportMutationError,
  });
}

/** What the completion form starts from; `registrationId` null = closed. */
export function useRegistrationCompletion(
  eventId: string,
  registrationId: string | null,
) {
  return useQuery({
    queryKey: ["registration-completion", eventId, registrationId],
    queryFn: () => gateways.accommodation.getCompletion(eventId, registrationId!),
    enabled: registrationId !== null,
    // The profile may change in Logto at any time: never start from a stale copy.
    staleTime: 0,
    gcTime: 0,
  });
}

/** Completes a student's registration (ADR 0011), then refreshes the lists. */
export function useCompleteRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; input: RegistrationCompletionInput }) =>
      gateways.accommodation.completeRegistration(
        eventId,
        vars.registrationId,
        vars.input,
      ),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
        qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
      ]),
    onError: reportMutationError,
  });
}

/** The exact search for whoever takes a place: e-mail, phone, code or Logto ID. */
export function useFindNewcomer(eventId: string) {
  return useMutation({
    mutationFn: (query: string) => gateways.accommodation.findNewcomer(eventId, query),
    onError: reportMutationError,
  });
}

/** Read-only lookup of the sign-in account behind an exact e-mail or phone. */
export function useLookupAccount(eventId: string) {
  return useMutation({
    mutationFn: (identifier: { email?: string; phone?: string }) =>
      gateways.accommodation.lookupAccount(eventId, identifier),
    onError: reportMutationError,
  });
}

/** Staff register a participant on the spot, then refresh every list that shows them. */
export function useCreateParticipant(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DeskParticipantInput) =>
      gateways.accommodation.createParticipant(eventId, input),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
        qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
        qc.invalidateQueries({ queryKey: qk.accommodationBoard(eventId) }),
        qc.invalidateQueries({ queryKey: qk.travelGroups(eventId) }),
      ]),
    onError: reportMutationError,
  });
}

/** Both come from the same stored JSON, so their keys are in the same order. */
const samePaymentAnswers = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Who others mark aboard, what was paid on the bus, the payment answers given
 * at registration and whose registration is still incomplete, polled while the
 * boarding page is open. Rows in `saving` are left alone; `onChanged` gets the
 * rows another desk changed. A passenger the list does not have, one cancelled
 * since, one moved to another coach, or a change in the travel groups reloads
 * the list instead.
 */
export function useBoardingLiveChanges(
  eventId: string,
  enabled: boolean,
  { saving, onChanged }: LiveChangeOptions,
): LiveStatus {
  const qc = useQueryClient();
  const key = qk.accommodationParticipants(eventId);
  return useLiveChanges<BoardingChangeDto>({
    key,
    enabled,
    fetch: (since) => gateways.accommodation.boardingChanges(eventId, since),
    apply: (changes) => {
      const view = qc.getQueryData<OperationalViewDto>(key);
      if (!view) return;
      const byId = new Map(view.participants.map((row) => [row.registration.id, row]));
      const reshaped = changes.some((c) => {
        const row = byId.get(c.registrationId);
        if (!row) return c.active;
        return !c.active || (row.bus?.id ?? null) !== c.busId;
      });
      if (reshaped) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      const changed: string[] = [];
      for (const c of changes) {
        const row = byId.get(c.registrationId);
        if (
          !row ||
          saving.has(c.registrationId) ||
          (row.logistics.boardedAt === c.boardedAt &&
            row.logistics.willAttend === c.willAttend &&
            row.logistics.logisticsCallStatus === c.logisticsCallStatus &&
            row.payment.transportOnBusStatus === c.transportOnBusStatus &&
            samePaymentAnswers(row.registration.payment, c.payment) &&
            row.incomplete === c.incomplete)
        ) {
          continue;
        }
        patchRow(qc, eventId, c.registrationId, (prev) => ({
          ...prev,
          incomplete: c.incomplete,
          registration: { ...prev.registration, payment: c.payment },
          logistics: {
            ...prev.logistics,
            boardedAt: c.boardedAt,
            willAttend: c.willAttend,
            logisticsCallStatus: c.logisticsCallStatus,
            status: deriveArrivalStatus({
              ...prev.logistics,
              boardedAt: c.boardedAt,
              willAttend: c.willAttend,
            }),
          },
          payment: { ...prev.payment, transportOnBusStatus: c.transportOnBusStatus },
        }));
        changed.push(c.registrationId);
      }
      if (changed.length > 0) onChanged?.(changed);
    },
  });
}

/**
 * Who others register, mark aboard or not coming, their notes, the payment
 * answers given at registration, whose registration is still incomplete and
 * their additional categories, polled while the Registry is open. Rows in `saving` are left alone;
 * `onChanged` gets the rows another desk changed. A participant the list does
 * not have, one cancelled since, one moved to another coach, or a change in the
 * travel groups or their notes reloads the list instead.
 */
export function useRegistryLiveChanges(
  eventId: string,
  enabled: boolean,
  { saving, onChanged }: LiveChangeOptions,
): LiveStatus {
  const qc = useQueryClient();
  const key = qk.accommodationParticipants(eventId);
  return useLiveChanges<RegistryChangeDto>({
    key,
    enabled,
    fetch: (since) => gateways.accommodation.registryChanges(eventId, since),
    apply: (changes) => {
      const view = qc.getQueryData<OperationalViewDto>(key);
      if (!view) return;
      const byId = new Map(view.participants.map((row) => [row.registration.id, row]));
      const reshaped = changes.some((c) => {
        const row = byId.get(c.registrationId);
        if (!row) return c.active;
        return !c.active || (row.bus?.id ?? null) !== c.busId;
      });
      if (reshaped) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      const changed: string[] = [];
      for (const c of changes) {
        const row = byId.get(c.registrationId);
        const additionalCategories = c.additionalCategories.map((extra) => ({
          id: extra.categoryId,
          name: extra.name,
        }));
        const sameAdditionalCategories =
          JSON.stringify(row?.registration.additionalCategories ?? []) ===
          JSON.stringify(additionalCategories);
        if (
          !row ||
          saving.has(c.registrationId) ||
          (row.logistics.willAttend === c.willAttend &&
            row.logistics.boardedAt === c.boardedAt &&
            row.logistics.arrivedAt === c.arrivedAt &&
            row.logistics.note === c.note &&
            samePaymentAnswers(row.registration.payment, c.payment) &&
            row.incomplete === c.incomplete &&
            sameAdditionalCategories)
        ) {
          continue;
        }
        if (!sameAdditionalCategories) {
          // An open panel reads its own list.
          void qc.invalidateQueries({
            queryKey: qk.participations(eventId, c.registrationId),
          });
        }
        patchRow(qc, eventId, c.registrationId, (prev) => {
          const facts = {
            willAttend: c.willAttend,
            boardedAt: c.boardedAt,
            arrivedAt: c.arrivedAt,
          };
          return {
            ...prev,
            incomplete: c.incomplete,
            registration: {
              ...prev.registration,
              payment: c.payment,
              additionalCategories,
            },
            logistics: {
              ...prev.logistics,
              ...facts,
              note: c.note,
              status: deriveArrivalStatus(facts),
            },
          };
        });
        changed.push(c.registrationId);
      }
      if (changed.length > 0) onChanged?.(changed);
    },
  });
}

export function useSetBoarding(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; boarded: boolean }) =>
      gateways.accommodation.setBoarding(
        eventId,
        vars.registrationId,
        vars.boarded,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/** `Разпределение`: a selection not aboard, as one change. */
export function useMarkNotBoardedMany(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationIds: string[] }) =>
      gateways.accommodation.markNotBoardedMany(eventId, vars.registrationIds),
    // The states come back in the order of the (distinct) ids sent.
    onSuccess: (states, vars) =>
      states.forEach((raw, i) =>
        patchRow(qc, eventId, vars.registrationIds[i]!, (row) => ({
          ...row,
          logistics: foldLogistics(raw),
        })),
      ),
    onError: reportMutationError,
  });
}

export function useSetAttendanceIntent(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; willAttend: boolean }) =>
      gateways.accommodation.setAttendanceIntent(
        eventId,
        vars.registrationId,
        vars.willAttend,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/**
 * Set the call status (legacy "СТАТУС НА ОБАЖДАНЕ"). `callStatus` is the
 * TARGET state the caller computed (see `nextCallStatus`) — the server never
 * cycles, so two desks clicking at once each land on an explicit value rather
 * than racing each other through the cycle.
 */
export function useSetCallStatus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; callStatus: CallStatus }) =>
      gateways.accommodation.setCallStatus(
        eventId,
        vars.registrationId,
        vars.callStatus,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/** Logistics' own call status (the coach's „Обаждане“); the TARGET state. */
export function useSetLogisticsCallStatus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; callStatus: CallStatus }) =>
      gateways.accommodation.setLogisticsCallStatus(
        eventId,
        vars.registrationId,
        vars.callStatus,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/**
 * „Няма да дойде“ on the coach — the same fact the desks and the Registry see.
 * Undoing it with `board` marks them aboard at once.
 */
export function useSetCoachNotComing(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      registrationId: string;
      input: { notComing: true } | { notComing: false; board: boolean };
    }) =>
      gateways.accommodation.setCoachNotComing(
        eventId,
        vars.registrationId,
        vars.input,
      ),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/** Set (or, with `null`/blank, clear) the staff-only note on a participant. */
export function useSetStaffNote(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; note: string | null }) =>
      gateways.accommodation.setStaffNote(eventId, vars.registrationId, vars.note),
    onSuccess: (raw, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        logistics: foldLogistics(raw),
      })),
    onError: reportMutationError,
  });
}

/**
 * Set (or clear) the staff-only note on a travel group. Every member's row
 * carries it, so all of them are patched with what was sent (the server trims
 * it; a blank note is cleared).
 */
export function useSetTravelGroupNote(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { travelGroupId: string; note: string | null }) =>
      gateways.accommodation.setTravelGroupNote(eventId, vars.travelGroupId, vars.note),
    onSuccess: (_, vars) => {
      const note = vars.note?.trim() || null;
      qc.setQueryData<OperationalViewDto>(
        qk.accommodationParticipants(eventId),
        (prev) =>
          prev && {
            ...prev,
            participants: prev.participants.map((row) =>
              row.travelGroup?.id === vars.travelGroupId
                ? { ...row, travelGroup: { ...row.travelGroup, note } }
                : row,
            ),
          },
      );
    },
    onError: reportMutationError,
  });
}

/**
 * Set payment. Callers pass ONLY the field their screen owns — the bus screen
 * sends `transportOnBusStatus`, the desks `accommodationStatus` or
 * `transportAdvanceStatus`. Omitting the
 * other leaves it untouched server-side; sending `null` clears it.
 *
 * `onSuccess` applies ONLY the field(s) THIS call actually sent, taking their
 * confirmed post-write value from the response — it does not spread the whole
 * response object over the cached `payment`. The response is the server's full
 * payment row (both fields) regardless of which one this call wrote, so a
 * naive `{ ...row, payment }` replace is a race: because these screens never
 * refetch, if two racing writes touch the two different fields (one from
 * ParticipantsPage's ПЛАЩАНЕ column, one from InBusPage's transport dropdown)
 * and their responses land out of commit order, the later-arriving response
 * can carry a stale value for the field IT didn't intend to change and wipe
 * out the sibling write's already-cached result — invisible until reload.
 * Merging only the field(s) named in `vars` leaves whatever is already in the
 * cache for the other field alone, so a concurrent write to it (in flight or
 * already landed) is never clobbered.
 */
export function useSetPayment(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      registrationId: string;
      accommodationStatus?: PaymentStatus | null;
      transportAdvanceStatus?: PaymentStatus | null;
      transportOnBusStatus?: PaymentStatus | null;
    }) => {
      const { registrationId, ...input } = vars;
      return gateways.accommodation.setPayment(eventId, registrationId, input);
    },
    onSuccess: (payment, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({
        ...row,
        payment: {
          ...row.payment,
          ...(vars.accommodationStatus !== undefined
            ? { accommodationStatus: payment.accommodationStatus }
            : {}),
          ...(vars.transportAdvanceStatus !== undefined
            ? { transportAdvanceStatus: payment.transportAdvanceStatus }
            : {}),
          ...(vars.transportOnBusStatus !== undefined
            ? { transportOnBusStatus: payment.transportOnBusStatus }
            : {}),
        },
      })),
    onError: reportMutationError,
  });
}

/** All hotels' board for `Хотели и групи` (accommodation:rooms|admin). */
export function useBoard(eventId: string) {
  return useQuery({
    queryKey: qk.accommodationBoard(eventId),
    queryFn: () => gateways.accommodation.listBoard(eventId),
    enabled: Boolean(eventId),
  });
}

/**
 * Move a travel group to another hotel.
 *
 * Committing this CLEARS the group members' room assignments in the old
 * hotel, so callers must confirm first and show the count. Taking a group out
 * of its hotel ("Без настаняване") is {@link useUnplaceGroup}.
 *
 * Invalidates both the board and the participants projection, since rooms
 * change on many rows at once — this is the one place in the module a full
 * refetch (rather than the usual cache patch) is correct.
 */
export function useMovePlacement(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      travelGroupId: string;
      eventHotelId: string;
      pinned: boolean;
    }) =>
      gateways.accommodation.movePlacement(eventId, vars.travelGroupId, {
        eventHotelId: vars.eventHotelId,
        pinned: vars.pinned,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.accommodationBoard(eventId) });
      qc.invalidateQueries({
        queryKey: qk.accommodationParticipants(eventId),
      });
    },
    onError: reportMutationError,
  });
}

/**
 * Everything a group or membership change can touch: both boards (the hotel
 * boards share the board key's prefix) and the participants projection —
 * groups, hotels and rooms change on many rows at once.
 */
function invalidateGroupViews(
  qc: ReturnType<typeof useQueryClient>,
  eventId: string,
): void {
  qc.invalidateQueries({ queryKey: qk.accommodationBoard(eventId) });
  qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) });
  qc.invalidateQueries({ queryKey: qk.travelGroups(eventId) });
}

/** Take a group out of its hotel (Без настаняване). Clears its rooms: confirm first. */
export function useUnplaceGroup(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { travelGroupId: string }) =>
      gateways.accommodation.unplaceGroup(eventId, vars.travelGroupId),
    onSuccess: () => invalidateGroupViews(qc, eventId),
    onError: reportMutationError,
  });
}

/**
 * Split members off a group into a new subgroup ("<name> (2)"). It stays in
 * the source's hotel unless `eventHotelId` says otherwise (`null` = no hotel).
 */
export function useSplitTravelGroup(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      travelGroupId: string;
      registrationIds: string[];
      eventHotelId?: string | null;
    }) =>
      gateways.accommodation.splitTravelGroup(eventId, vars.travelGroupId, {
        registrationIds: vars.registrationIds,
        eventHotelId: vars.eventHotelId,
      }),
    onSuccess: () => invalidateGroupViews(qc, eventId),
    onError: reportMutationError,
  });
}

/** Move one participant into another group, or `null` = back to their main group. */
export function useAssignTravelGroup(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationId: string; travelGroupId: string | null }) =>
      gateways.accommodation.assignTravelGroup(
        eventId,
        vars.registrationId,
        vars.travelGroupId,
      ),
    onSuccess: () => invalidateGroupViews(qc, eventId),
    onError: reportMutationError,
  });
}

/** One hotel's board — `Настаняване → {hotel}` (rooms manager). Names/roles are
 * joined from `useOperationalParticipants` by the caller, same as `useBoard`. */
export function useHotelBoard(eventId: string, eventHotelId: string) {
  return useQuery({
    queryKey: qk.accommodationHotelBoard(eventId, eventHotelId),
    queryFn: () => gateways.accommodation.getHotelBoard(eventId, eventHotelId),
    enabled: Boolean(eventId && eventHotelId),
  });
}

/**
 * One hotel's rooms, WITHOUT occupants (Task 1 correction: `listRooms` never
 * carries an occupant list, not even an empty one — see `RoomDto`'s doc). Kept
 * for parity with the interface this task produces; the room manager itself
 * renders occupancy from {@link useHotelBoard}, whose rooms always carry a
 * (possibly empty) `occupants` array.
 */
export function useRooms(eventId: string, eventHotelId: string) {
  return useQuery({
    queryKey: qk.accommodationRooms(eventId, eventHotelId),
    queryFn: () => gateways.accommodation.listRooms(eventId, eventHotelId),
    enabled: Boolean(eventId && eventHotelId),
  });
}

/**
 * Invalidate every projection a room write can affect, and — critically —
 * return the combined promise so the caller's `onSuccess` can `await` it.
 *
 * `invalidateQueries` on an actively-mounted query doesn't just mark it
 * stale, it also refetches it, and the promise it returns resolves only once
 * that refetch has landed in the cache. TanStack Query's mutation machinery
 * (`@tanstack/query-core`'s `Mutation.execute`) `await`s whatever
 * `options.onSuccess` returns *before* dispatching the "success" state that
 * clears `isPending` and runs `onSettled` — confirmed against
 * `@tanstack/react-query@5.101.2` (`frontend/package.json`) by reading
 * `node_modules/@tanstack/query-core/build/modern/mutation.js`. So returning
 * this promise (instead of the previous `: void` — which discarded it) is
 * what makes a write's pending state span the full refetch, not just the
 * network round-trip.
 *
 * This matters specifically for `useSetRoomOccupants`: its payload is built
 * from the room's *rendered* occupant snapshot, and `PUT` REPLACES the room's
 * list. Without this, a second write to the same room could read a snapshot
 * that predates the first write's refetch and silently resend a payload that
 * omits the first write's addition — see `RoomManagerPage`'s per-room lock,
 * which relies on this promise settling before it releases the lock.
 */
function invalidateRooms(
  qc: QueryClient,
  eventId: string,
  eventHotelId: string,
): Promise<void> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.accommodationRooms(eventId, eventHotelId) }),
    qc.invalidateQueries({
      queryKey: qk.accommodationHotelBoard(eventId, eventHotelId),
    }),
    // `СТАЯ` is a column on Участници, so that projection is stale too.
    qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
  ]).then(() => undefined);
}

// --- Hotel catalog (admin inventory) ------------------------------------------

/**
 * The global hotel catalog, for the admin console's Хотели page. Shares
 * {@link useEventHotels}'s catalog cache key — same endpoint, same data.
 */
export function useHotelCatalog() {
  return useQuery({
    queryKey: qk.hotelCatalog,
    queryFn: () => gateways.accommodation.listHotels(),
  });
}

/**
 * Catalog writes refresh the catalog and every event's hotel list — the
 * latter embeds the catalog name (see {@link useEventHotels}), so a rename
 * must not leave the module's hotel menus stale.
 */
function invalidateHotelCatalog(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: qk.hotelCatalog });
  void qc.invalidateQueries({
    predicate: (q) => q.queryKey[0] === "events" && q.queryKey[2] === "hotels",
  });
}

/** Errors are left to the caller: the form dialog shows them inline. */
export function useCreateHotel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: HotelInput) => gateways.accommodation.createHotel(input),
    onSuccess: () => invalidateHotelCatalog(qc),
  });
}

/** Errors are left to the caller: the form dialog shows them inline. */
export function useUpdateHotel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { hotelId: string; input: Partial<HotelInput> }) =>
      gateways.accommodation.updateHotel(vars.hotelId, vars.input),
    onSuccess: () => invalidateHotelCatalog(qc),
  });
}

// --- Event hotels (admin inventory) -------------------------------------------

/**
 * Event-hotel writes refresh the event's hotel list and its board, which
 * carries each hotel's capacity.
 */
function invalidateEventHotels(qc: QueryClient, eventId: string) {
  void qc.invalidateQueries({ queryKey: qk.eventHotels(eventId) });
  void qc.invalidateQueries({ queryKey: qk.accommodationBoard(eventId) });
}

export function useAddEventHotel(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EventHotelInput) =>
      gateways.accommodation.addEventHotel(eventId, input),
    onSuccess: () => invalidateEventHotels(qc, eventId),
    onError: reportMutationError,
  });
}

export function useUpdateEventHotel(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      eventHotelId: string;
      input: { capacity?: number | null; position?: number };
    }) =>
      gateways.accommodation.updateEventHotel(
        eventId,
        vars.eventHotelId,
        vars.input,
      ),
    onSuccess: () => invalidateEventHotels(qc, eventId),
    onError: reportMutationError,
  });
}

/** 409 (groups still placed / people roomed) surfaces via the toast. */
export function useRemoveEventHotel(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventHotelId: string) =>
      gateways.accommodation.removeEventHotel(eventId, eventHotelId),
    onSuccess: () => invalidateEventHotels(qc, eventId),
    onError: reportMutationError,
  });
}

export function useCopyEventHotels(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourceEventId: string) =>
      gateways.accommodation.copyEventHotels(eventId, sourceEventId),
    onSuccess: () => invalidateEventHotels(qc, eventId),
    onError: reportMutationError,
  });
}

// --- Coaches (admin inventory) ------------------------------------------------

/**
 * The full coach rows for the admin Transport tab (`logistics:admin`).
 * Shares {@link useBuses}'s cache key — same endpoint, same data.
 */
export function useEventBuses(eventId: string, enabled = true) {
  return useQuery({
    queryKey: qk.buses(eventId),
    queryFn: () => gateways.accommodation.listBuses(eventId),
    enabled: enabled && Boolean(eventId),
  });
}

export function useCreateBus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BusInput) => gateways.accommodation.createBus(eventId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.buses(eventId) }),
    onError: reportMutationError,
  });
}

export function useUpdateBus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { busId: string; input: Partial<BusInput> }) =>
      gateways.accommodation.updateBus(eventId, vars.busId, vars.input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.buses(eventId) }),
    onError: reportMutationError,
  });
}

export function useDeleteBus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (busId: string) => gateways.accommodation.deleteBus(eventId, busId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.buses(eventId) }),
    onError: reportMutationError,
  });
}

/**
 * Replace a coach's escorts (`logistics:admin`). `grantRole` confirms giving
 * „Придружител автобус“ to those who lack it; the team then shows the new role.
 */
export function useSetBusEscorts(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { busId: string; subjects: string[]; grantRole: boolean }) =>
      gateways.accommodation.setBusEscorts(
        eventId,
        vars.busId,
        vars.subjects,
        vars.grantRole,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.buses(eventId) });
      void qc.invalidateQueries({ queryKey: qk.team(eventId) });
    },
    onError: reportMutationError,
  });
}

/**
 * Put participants on a coach by hand (pinned), or take them off with `null`.
 * Several at once for the "move the selection" action; the list is refetched
 * once when all are written.
 */
export function useAssignBus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { registrationIds: string[]; busId: string | null }) =>
      gateways.accommodation.assignBusMany(eventId, vars.registrationIds, vars.busId),
    onSettled: () =>
      qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
    onError: reportMutationError,
  });
}

export function useCreateRoom(eventId: string, eventHotelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (label: string) =>
      gateways.accommodation.createRoom(eventId, eventHotelId, label),
    onSuccess: () => invalidateRooms(qc, eventId, eventHotelId),
    onError: reportMutationError,
  });
}

export function useDeleteRoom(eventId: string, eventHotelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => gateways.accommodation.deleteRoom(roomId),
    onSuccess: () => invalidateRooms(qc, eventId, eventHotelId),
    onError: reportMutationError,
  });
}

/**
 * Set a room's occupants. `PUT` REPLACES the list, so callers send the room's
 * RESULTING membership, never a diff.
 *
 * A participant occupies at most one room, so adding someone who is already
 * roomed elsewhere moves them — the server removes them from the old room. That
 * is why this invalidates rather than patching a single room: one write can
 * change two rooms. The mutation resolves to `{ occupants: number }` only (Task
 * 1 correction) — never read a `RoomDto` off it; the invalidation above is what
 * refreshes the actual occupant lists.
 *
 * Because the caller (`RoomManagerPage`) builds every payload from the room's
 * *rendered* occupant snapshot, `onSuccess` here MUST stay awaited by the
 * mutation (see {@link invalidateRooms}'s doc) — otherwise a second write to
 * the same room, fired while the first write's refetch is still in flight,
 * would read a stale snapshot and silently drop the first write's addition.
 * That alone isn't sufficient, though: it serializes *this hook's* two calls,
 * but does nothing about two *different* `useSetRoomOccupants` callers (e.g.
 * two people dropped on the same room in quick succession, each going through
 * its own `mutate` call) racing each other — that half of the fix is the
 * per-destination-room lock in `RoomManagerPage`.
 */
export function useSetRoomOccupants(eventId: string, eventHotelId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { roomId: string; registrationIds: string[] }) =>
      gateways.accommodation.setRoomOccupants(vars.roomId, vars.registrationIds),
    onSuccess: () => invalidateRooms(qc, eventId, eventHotelId),
    onError: reportMutationError,
  });
}

export function useSubstituteParticipant(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      sourceRegistrationId: string;
      input: SubstituteParticipantInput;
    }) =>
      gateways.accommodation.substituteParticipant(
        eventId,
        vars.sourceRegistrationId,
        vars.input,
      ),
    onSuccess: async (data) => {
      const hotelInvalidations = (data?.affectedEventHotelIds ?? []).map((hotelId) =>
        qc.invalidateQueries({
          queryKey: qk.accommodationRooms(eventId, hotelId),
        }),
      );
      await Promise.all([
        qc.invalidateQueries({
          queryKey: qk.accommodationParticipants(eventId),
        }),
        qc.invalidateQueries({
          queryKey: qk.participants(eventId),
        }),
        qc.invalidateQueries({
          queryKey: qk.accommodationBoard(eventId),
        }),
        qc.invalidateQueries({
          queryKey: qk.travelGroups(eventId),
        }),
        qc.invalidateQueries({
          queryKey: ["audit-log"],
        }),
        ...hotelInvalidations,
      ]);
    },
    onError: reportMutationError,
  });
}

