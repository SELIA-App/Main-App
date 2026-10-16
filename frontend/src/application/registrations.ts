import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  EventDto,
  EventParticipant,
  RegistrationDto,
  RegistrationForm,
} from "@/core/entities";
import type {
  AdminParticipantProfileUpdate,
  AdminRegistrationUpdate,
  ExportParticipantsInput,
  RegistrationUpdate,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { useEvents } from "./events";
import { qk } from "./queryKeys";

export function useRegisterForEvent(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: RegistrationForm) =>
      gateways.registrations.register(eventId, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) });
      qc.invalidateQueries({ queryKey: qk.myRegistrations });
    },
  });
}

/**
 * All of the signed-in user's registrations, fetched via `/api/me/registrations`.
 * Avoids N fan-out requests and false 404s for events the user hasn't registered for.
 */
export function useMyRegistrations(enabled = true) {
  const events = useEvents(enabled);
  const myRegs = useQuery({
    queryKey: qk.myRegistrations,
    queryFn: () => gateways.registrations.listMine(),
    enabled,
  });

  const eventsList = events.data ?? [];
  const regsList = myRegs.data ?? [];

  const data = regsList
    .map((registration) => {
      const event = eventsList.find((e) => e.id === registration.eventId);
      return event ? { event, registration } : null;
    })
    .filter(
      (x): x is { event: EventDto; registration: RegistrationDto } => x != null,
    );

  const isLoading = events.isLoading || myRegs.isLoading;
  const status: "pending" | "error" | "success" =
    events.isError || myRegs.isError
      ? "error"
      : events.isSuccess && myRegs.isSuccess
        ? "success"
        : "pending";

  return {
    data,
    isLoading,
    isError: status === "error",
    status,
    refetch: myRegs.refetch,
  };
}

export function useMyRegistration(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.myRegistration(eventId ?? ""),
    queryFn: () => gateways.registrations.getMine(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

export function useUpdateMyRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegistrationUpdate) =>
      gateways.registrations.updateMine(eventId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) });
      qc.invalidateQueries({ queryKey: qk.myRegistrations });
    },
  });
}

export function useCancelMyRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      gateways.registrations.cancelMine(eventId, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myRegistration(eventId) });
      qc.invalidateQueries({ queryKey: qk.myRegistrations });
    },
  });
}

export function useAdminCancelRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; reason?: string }) =>
      gateways.registrations.adminCancel(vars.id, vars.reason),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
  });
}

export function useEventParticipants(
  eventId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.participants(eventId ?? ""),
    queryFn: () => gateways.registrations.listParticipants(eventId!),
    enabled: Boolean(eventId) && enabled,
  });
}

/** Admin: update a registration's status/attendance, then refresh the list. */
export function useAdminUpdateRegistration(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: AdminRegistrationUpdate }) =>
      gateways.registrations.adminUpdate(vars.id, vars.input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    },
  });
}

/**
 * Admin: flip a registration's certificate flags. Optimistic and cache-patching
 * rather than invalidating: the participant list resolves every Logto profile,
 * so refetching it per checkbox click would make a 400-row worklist crawl.
 */
export function useSetCertificateFlags(eventId: string) {
  const qc = useQueryClient();
  const key = qk.participants(eventId);
  const patch = (id: string, change: (r: RegistrationDto) => RegistrationDto) =>
    qc.setQueryData<EventParticipant[]>(key, (rows) =>
      rows?.map((p) =>
        p.registration.id === id
          ? { ...p, registration: change(p.registration) }
          : p,
      ),
    );
  return useMutation({
    mutationFn: (vars: {
      id: string;
      input: Pick<
        AdminRegistrationUpdate,
        "certificateWritten" | "handwrittenCertificate"
      >;
    }) => gateways.registrations.adminUpdate(vars.id, vars.input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc
        .getQueryData<EventParticipant[]>(key)
        ?.find((p) => p.registration.id === id)?.registration;
      patch(id, (r) => ({ ...r, ...input }));
      return { previous };
    },
    onError: (_error, { id }, context) => {
      if (context?.previous) patch(id, () => context.previous!);
    },
    onSuccess: (registration) => patch(registration.id, () => registration),
  });
}

/** Admin: correct personal details in Logto and refresh this event's roster. */
export function useAdminUpdateParticipantProfile(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; input: AdminParticipantProfileUpdate }) =>
      gateways.registrations.adminUpdateProfile(vars.id, vars.input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.participants(eventId) }),
        qc.invalidateQueries({ queryKey: qk.accommodationParticipants(eventId) }),
      ]);
    },
  });
}

export function useExportSchema(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.exportSchema(eventId ?? ""),
    queryFn: () => gateways.registrations.getExportSchema(eventId!),
    enabled: Boolean(eventId) && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useExportParticipants(eventId: string | undefined) {
  return useMutation({
    mutationFn: (input: ExportParticipantsInput) =>
      gateways.registrations.exportParticipants(eventId!, input),
  });
}
