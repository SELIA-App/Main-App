import type {
  ProtocolExportOptions,
  ProtocolFile,
  ProtocolScopeWarnings,
} from "../../entities";

/** Protocol export — for scoring admins and coordinators. */
export interface ProtocolGateway {
  /** Every category and age group the export offers, with its warnings. */
  warnings(eventId: string): Promise<ProtocolScopeWarnings[]>;
  /** The sample template (.xlsx). */
  sampleTemplate(): Promise<Blob>;
  /** Fills the template (.xlsx) with the results of the chosen scopes. */
  exportProtocols(
    eventId: string,
    template: File,
    options: ProtocolExportOptions,
  ): Promise<ProtocolFile>;
}
