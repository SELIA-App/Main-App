import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  deriveArrivalStatus,
  type ArrivalStatus,
  type OperationalParticipantDto,
  type OperationalViewDto,
  type PaymentStatus,
} from "@/core/entities/accommodation";
import type { OperationalParticipantLogistics } from "@/core/ports";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

export function useOperationalParticipants(eventId: string) {
  return useQuery({
    queryKey: qk.accommodationParticipants(eventId),
    queryFn: () => gateways.accommodation.listParticipants(eventId),
    enabled: Boolean(eventId),
  });
}

/**
 * The event's hotels, each already carrying its display name.
 *
 * `GET /events/:eventId/hotels` returns only `hotelId`, so this joins the global
 * catalog to resolve names. Every consumer (nav, board, room manager) needs the
 * name, so the join happens once here rather than at each call site.
 */
export function useEventHotels(eventId: string) {
  const catalog = useQuery({
    queryKey: qk.hotelCatalog,
    queryFn: () => gateways.accommodation.listHotels(),
    staleTime: 5 * 60_000, // The catalog changes rarely.
  });

  return useQuery({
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
      return eventHotels.map((eh) => ({
        ...eh,
        // Fall back to the id so a catalog miss is visible, never blank.
        name: names.get(eh.hotelId) ?? eh.hotelId,
      }));
    },
    // Wait for the catalog to settle (success OR error) before running —
    // otherwise a catalog failure would leave this query `enabled: false`
    // forever, stuck in `isLoading` with no error ever surfacing.
    enabled: Boolean(eventId) && (catalog.isSuccess || catalog.isError),
  });
}

export function useBuses(eventId: string) {
  return useQuery({
    queryKey: qk.buses(eventId),
    queryFn: () => gateways.accommodation.listBuses(eventId),
    enabled: Boolean(eventId),
  });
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
      return { participants, totals: recomputeTotals(participants, prev.totals) };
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
  });
}

/**
 * Set payment. Callers pass ONLY the field their screen owns — the bus screen
 * sends `transportStatus`, the hotel screen `accommodationStatus`. Omitting the
 * other leaves it untouched server-side; sending `null` clears it.
 */
export function useSetPayment(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      registrationId: string;
      accommodationStatus?: PaymentStatus | null;
      transportStatus?: PaymentStatus | null;
    }) => {
      const { registrationId, ...input } = vars;
      return gateways.accommodation.setPayment(eventId, registrationId, input);
    },
    onSuccess: (payment, vars) =>
      patchRow(qc, eventId, vars.registrationId, (row) => ({ ...row, payment })),
  });
}
