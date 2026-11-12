import { useMutation, useQuery } from "@tanstack/react-query";
import type { ProtocolExportOptions } from "@/core/entities";
import { gateways } from "@/services/container";
import { qk } from "./queryKeys";

/** The categories and age groups the protocol export offers, with warnings; fresh on every open. */
export function useProtocolWarnings(eventId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: qk.protocolWarnings(eventId ?? ""),
    queryFn: () => gateways.protocols.warnings(eventId!),
    enabled: Boolean(eventId) && enabled,
    staleTime: 0,
    gcTime: 0,
  });
}

/** Downloads the sample template; the dialog shows errors. */
export function useDownloadSampleProtocolTemplate() {
  return useMutation({ mutationFn: () => gateways.protocols.sampleTemplate() });
}

/** Fills the chosen template; the dialog shows errors (`message` and `issues`). */
export function useExportProtocols(eventId: string) {
  return useMutation({
    mutationFn: (input: { template: File; options: ProtocolExportOptions }) =>
      gateways.protocols.exportProtocols(eventId, input.template, input.options),
  });
}
