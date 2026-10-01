import type {
  EventParticipant,
  RegistrationDto,
  RegistrationForm,
} from "../../entities";

/**
 * Admin-edit body for `PATCH /registrations/:id` (requires `manage:registrations`).
 * The backend's `updateRegistrationSchema` is `registrationFormBaseSchema.partial()`
 * plus `status`/`attended` — mirrored here as `Partial<RegistrationForm>` (which
 * makes even `participationRole` optional, matching the backend) plus the same
 * two extras. Added for the accommodation module's participant edit sheet,
 * which only ever sends the enrollment-field subset the sheet itself edits.
 */
export interface AdminRegistrationUpdate extends Partial<RegistrationForm> {
  status?: Exclude<RegistrationDto["status"], "cancelled_by_participant" | "cancelled_by_admin">;
  attended?: boolean;
}

export interface ExportColumnDto {
  id: string;
  label: string;
  group: string;
  groupLabel: string;
  defaultSelected: boolean;
}

export interface ExportPresetDto {
  id: string;
  name: string;
  description: string;
  columns: string[];
}

export interface ExportSchemaDto {
  columns: ExportColumnDto[];
  presets: ExportPresetDto[];
}

export interface ExportParticipantsFilters {
  roles?: RegistrationDto["participationRole"][];
  status?: RegistrationDto["status"][];
  attended?: boolean;
  categoryId?: string;
  subcategoryId?: string;
}

export interface ExportParticipantsInput {
  columns?: string[];
  filters?: ExportParticipantsFilters;
}

export interface RegistrationGateway {
  register(eventId: string, form: RegistrationForm): Promise<RegistrationDto>;
  listParticipants(eventId: string): Promise<EventParticipant[]>;
  getMine(eventId: string): Promise<RegistrationDto | null>;
  listMine(): Promise<RegistrationDto[]>;
  updateMine(
    eventId: string,
    input: Partial<RegistrationForm>,
  ): Promise<RegistrationDto>;
  cancelMine(eventId: string, reason: string): Promise<RegistrationDto>;
  adminCancel(id: string, reason?: string): Promise<RegistrationDto>;
  adminUpdate(
    id: string,
    input: AdminRegistrationUpdate,
  ): Promise<RegistrationDto>;
  getExportSchema(eventId: string): Promise<ExportSchemaDto>;
  exportParticipants(
    eventId: string,
    input: ExportParticipantsInput,
  ): Promise<Blob>;
}
