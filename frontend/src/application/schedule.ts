import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  ScheduleCopyInput,
  ScheduleEntryInput,
  ScheduleMoveInput,
  ScheduleOwnerInput,
} from "@/core/entities";
import { ApiError } from "@/infrastructure/http/apiClient";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** The stale-write message shown for a 409 on an entry. */
export const ENTRY_CONFLICT_MESSAGE =
  "Записът е променен от друг, отвори го наново";

/** The Schedule as the caller reads it (Staff everything, a juror the filtered view). */
export function useSchedule(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.schedule(eventId ?? ""),
    queryFn: () => gateways.schedule.get(eventId!),
    enabled: Boolean(eventId),
  });
}

/** „Моите задачи“: refreshed while open, the page is used during the event. */
/** An entry's history, newest first; fetched only while it is shown. */
export function useEntryHistory(eventId: string | undefined, entryId: string | null) {
  return useQuery({
    queryKey: qk.scheduleEntryHistory(eventId ?? "", entryId ?? ""),
    queryFn: () => gateways.schedule.entryHistory(eventId!, entryId!),
    enabled: Boolean(eventId && entryId),
  });
}

export function useMyTasks(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.scheduleMyTasks(eventId ?? ""),
    queryFn: () => gateways.schedule.myTasks(eventId!),
    enabled: Boolean(eventId),
    refetchInterval: 60_000,
  });
}

/** Busy intervals and total time per Owner for one day. */
export function useWorkload(eventId: string | undefined, date: string | undefined) {
  return useQuery({
    queryKey: qk.scheduleWorkload(eventId ?? "", date ?? ""),
    queryFn: () => gateways.schedule.workload(eventId!, date!),
    enabled: Boolean(eventId) && Boolean(date),
  });
}

/** The Locations with how many entries use each (Staff). */
export function useScheduleLocations(eventId: string | undefined) {
  return useQuery({
    queryKey: qk.scheduleLocations(eventId ?? ""),
    queryFn: () => gateways.schedule.listLocations(eventId!),
    enabled: Boolean(eventId),
  });
}

/** The other event's entries and Locations, for the copy picker (Staff with `schedule:admin`). */
export function useCopySource(
  eventId: string | undefined,
  sourceEventId: string | undefined,
) {
  return useQuery({
    queryKey: qk.scheduleCopySource(eventId ?? "", sourceEventId ?? ""),
    queryFn: () => gateways.schedule.copySource(eventId!, sourceEventId!),
    enabled: Boolean(eventId && sourceEventId),
  });
}

/** Copies the chosen entries and Locations; refetches the whole Schedule (its prefix covers Locations). */
export function useCopySchedule(eventId: string) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: (input: ScheduleCopyInput) => gateways.schedule.copy(eventId, input),
    onSuccess: refresh,
    onError: reportScheduleError,
  });
}

/** The Schedule as an Excel workbook (Staff); the page saves the returned file. */
export function useExportSchedule(eventId: string) {
  return useMutation({
    mutationFn: () => gateways.schedule.exportExcel(eventId),
    onError: reportScheduleError,
  });
}

/** The Staff an Owner can be; rarely changes, so it is kept for a while. */
export function useScheduleStaff(eventId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: qk.scheduleStaff(eventId ?? ""),
    queryFn: () => gateways.schedule.listStaff(eventId!),
    enabled: Boolean(eventId) && enabled,
    staleTime: 5 * 60_000,
  });
}

/** The 400 `issues` of a refused body, flattened to messages. */
export function issueMessages(error: unknown): string[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.issues)) return [];
  return error.issues
    .map((issue) =>
      typeof issue === "object" && issue && "message" in issue
        ? String((issue as { message: unknown }).message)
        : "",
    )
    .filter(Boolean);
}

/** Toast a failed write; a 409 means someone else got there first. */
export function reportScheduleError(error: unknown): void {
  if (error instanceof ApiError && error.status === 409) {
    toast.error(error.message || ENTRY_CONFLICT_MESSAGE);
    return;
  }
  toast.error(
    error instanceof ApiError
      ? error.message
      : "Действието не бе изпълнено. Опитайте отново.",
  );
}

/** Every write refetches: the Schedule is live and shared. */
function useRefresh(eventId: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.schedule(eventId) });
}

export function useUpdateSchedule(eventId: string) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: (input: { visible?: boolean; timelineLocked?: boolean }) =>
      gateways.schedule.update(eventId, input),
    onSuccess: refresh,
    onError: reportScheduleError,
  });
}

/** Create (no `entryId`) or edit an entry; the form shows its own errors. */
export function useSaveEntry(eventId: string) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: (args: {
      entryId?: string;
      expectedUpdatedAt?: string;
      input: ScheduleEntryInput;
    }) =>
      args.entryId && args.expectedUpdatedAt
        ? gateways.schedule.updateEntry(
            eventId,
            args.entryId,
            args.expectedUpdatedAt,
            args.input,
          )
        : gateways.schedule.createEntry(eventId, args.input),
    onSuccess: refresh,
    // A conflict also refreshes the list, so reopening shows the current entry.
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void refresh();
    },
  });
}

type EntryTarget = { entryId: string; expectedUpdatedAt: string };

/** An entry action that toasts failures and refetches either way. */
function useEntryAction<TArgs>(
  eventId: string,
  run: (args: TArgs) => Promise<unknown>,
) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: run,
    onSuccess: refresh,
    onError: (error) => {
      reportScheduleError(error);
      void refresh();
    },
  });
}

export function useSetEntryHidden(eventId: string) {
  return useEntryAction(eventId, (a: EntryTarget & { hidden: boolean }) =>
    gateways.schedule.setEntryHidden(eventId, a.entryId, a.expectedUpdatedAt, a.hidden),
  );
}

/** Replace an entry's Owners; the sheet shows its own errors. */
export function useSetOwners(eventId: string) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: (a: EntryTarget & { owners: ScheduleOwnerInput[] }) =>
      gateways.schedule.setOwners(eventId, a.entryId, a.expectedUpdatedAt, a.owners),
    onSuccess: refresh,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void refresh();
    },
  });
}

/** A timeline drag; failures toast and refetch so the block snaps back. */
export function useMoveEntry(eventId: string) {
  return useEntryAction(eventId, (a: EntryTarget & { to: ScheduleMoveInput }) =>
    gateways.schedule.moveEntry(eventId, a.entryId, a.expectedUpdatedAt, a.to),
  );
}

export function useSetDayHidden(eventId: string) {
  return useEntryAction(eventId, (a: { date: string; hidden: boolean }) =>
    gateways.schedule.setDayHidden(eventId, a.date, a.hidden),
  );
}

export function useWithdrawEntry(eventId: string) {
  return useEntryAction(eventId, (a: EntryTarget) =>
    gateways.schedule.withdrawEntry(eventId, a.entryId, a.expectedUpdatedAt),
  );
}

export function useRestoreEntry(eventId: string) {
  return useEntryAction(eventId, (a: EntryTarget) =>
    gateways.schedule.restoreEntry(eventId, a.entryId, a.expectedUpdatedAt),
  );
}

export function usePurgeEntry(eventId: string) {
  return useEntryAction(eventId, (a: EntryTarget) =>
    gateways.schedule.purgeEntry(eventId, a.entryId, a.expectedUpdatedAt),
  );
}

export function useCreateLocation(eventId: string) {
  return useEntryAction(eventId, (name: string) =>
    gateways.schedule.createLocation(eventId, name),
  );
}

export function useRenameLocation(eventId: string) {
  return useEntryAction(eventId, (a: { locationId: string; name: string }) =>
    gateways.schedule.renameLocation(eventId, a.locationId, a.name),
  );
}

export function useDeleteLocation(eventId: string) {
  return useEntryAction(eventId, (locationId: string) =>
    gateways.schedule.deleteLocation(eventId, locationId),
  );
}
