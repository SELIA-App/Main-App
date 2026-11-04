import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CertificateChangeDto,
  EventDto,
  ParticipantListDto,
  ParticipantTableReport,
  RegistrationWithAttendanceDto,
  RegistrationForm,
} from "@/core/entities";
import type {
  AdminParticipantProfileUpdate,
  CertificateUpdate,
  RegistrationStatusUpdate,
  ExportParticipantsInput,
  RegistrationUpdate,
} from "@/core/ports";
import { gateways } from "@/services/container";
import { useEvents } from "./events";
import {
  useLiveChanges,
  type LiveChangeOptions,
  type LiveStatus,
} from "./liveChanges";
import { qk } from "./queryKeys";

type CertificateFlags = NonNullable<
  ParticipantListDto["participants"][number]["certificates"]
>;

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
      (x): x is { event: EventDto; registration: RegistrationWithAttendanceDto } => x != null,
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
    mutationFn: (vars: { id: string; input: RegistrationUpdate }) =>
      gateways.registrations.adminUpdate(vars.id, vars.input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    },
  });
}

/**
 * The participant list rows with the caller's field groups: active
 * registrations, or every one with `includeCancelled` (`events:admin`).
 */
export function useParticipantRows(
  eventId: string | undefined,
  enabled = true,
  includeCancelled = false,
) {
  return useQuery({
    queryKey: includeCancelled
      ? qk.participantRowsWithCancelled(eventId ?? "")
      : qk.participantRows(eventId ?? ""),
    queryFn: () =>
      gateways.registrations.listParticipantRows(eventId!, { includeCancelled }),
    enabled: Boolean(eventId) && enabled,
  });
}

/** Staff: confirm or waitlist a registration, then refresh the list. */
export function useAdminSetRegistrationStatus(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; status: RegistrationStatusUpdate }) =>
      gateways.registrations.adminSetStatus(vars.id, vars.status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    },
  });
}

/**
 * Flip a registration's certificate flags (`scoring:certificates|admin`).
 * Optimistic and cache-patching rather than invalidating: the participant list
 * resolves every Logto profile and the category results, so refetching it per
 * checkbox click would make a 400-row worklist crawl.
 */
export function useSetCertificateFlags(eventId: string) {
  const qc = useQueryClient();
  const key = qk.participantRows(eventId);
  const patch = (
    id: string,
    change: (certificates: CertificateFlags) => CertificateFlags,
  ) =>
    qc.setQueryData<ParticipantListDto>(key, (list) =>
      list && {
        ...list,
        participants: list.participants.map((row) =>
          row.id === id && row.certificates
            ? { ...row, certificates: change(row.certificates) }
            : row,
        ),
      },
    );
  return useMutation({
    mutationFn: (vars: { id: string; input: CertificateUpdate }) =>
      gateways.registrations.setCertificate(vars.id, vars.input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc
        .getQueryData<ParticipantListDto>(key)
        ?.participants.find((row) => row.id === id)?.certificates;
      patch(id, (c) => ({ ...c, ...input }));
      return { previous };
    },
    onError: (_error, { id }, context) => {
      if (context?.previous) patch(id, () => context.previous!);
    },
  });
}

/**
 * What other desks tick on the certificates page, polled while it is open.
 * Rows in `saving` are left alone; `onChanged` gets the rows another desk
 * changed. A registration the list does not have, or one cancelled since,
 * reloads the list instead.
 */
export function useCertificateLiveChanges(
  eventId: string,
  enabled: boolean,
  { saving, onChanged }: LiveChangeOptions,
): LiveStatus {
  const qc = useQueryClient();
  const key = qk.participantRows(eventId);
  return useLiveChanges<CertificateChangeDto>({
    key,
    enabled,
    fetch: (since) => gateways.registrations.certificateChanges(eventId, since),
    apply: (changes) => {
      const list = qc.getQueryData<ParticipantListDto>(key);
      if (!list) return;
      const byId = new Map(list.participants.map((row) => [row.id, row]));
      if (changes.some((c) => byId.has(c.registrationId) !== c.active)) {
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return;
      }
      const updates = new Map(
        changes
          .filter((c) => {
            const flags = byId.get(c.registrationId)?.certificates;
            return (
              c.active &&
              flags !== undefined &&
              !saving.has(c.registrationId) &&
              (flags.certificateWritten !== c.certificateWritten ||
                flags.handwrittenCertificate !== c.handwrittenCertificate ||
                flags.attended !== c.attended)
            );
          })
          .map((c) => [c.registrationId, c]),
      );
      if (updates.size === 0) return;
      qc.setQueryData<ParticipantListDto>(key, (prev) =>
        prev && {
          ...prev,
          participants: prev.participants.map((row) => {
            const c = updates.get(row.id);
            return c && row.certificates
              ? {
                  ...row,
                  certificates: {
                    ...row.certificates,
                    certificateWritten: c.certificateWritten,
                    handwrittenCertificate: c.handwrittenCertificate,
                    attended: c.attended,
                  },
                }
              : row;
          }),
        },
      );
      onChanged?.([...updates.keys()]);
    },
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

export function useExportParticipantTable(eventId: string | undefined) {
  return useMutation({
    mutationFn: (report: ParticipantTableReport) =>
      gateways.registrations.exportParticipantTable(eventId!, report),
  });
}
