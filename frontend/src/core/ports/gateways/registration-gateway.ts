import type {
  CertificateChangeDto,
  EventParticipant,
  LiveChangesDto,
  TurnInChangeDto,
  RegistrationWithAttendanceDto,
  RegistrationDto,
  RegistrationForm,
  ParticipantListDto,
  ParticipantTableReport,
  TurnInParticipantDto,
} from "../../entities";

/**
 * Staff-edit body for `PATCH /registrations/:id` (`events:admin` or an accommodation desk; arrival is recorded at the Registry).
 * Creation requires the common registration fields, while update endpoints
 * deliberately accept nullable partial enrollment data for legacy/admin edits.
 */
type RequiredCreateField =
  | "region"
  | "settlement"
  | "tshirtSize"
  | "tshirtGender"
  | "transportationType"
  | "accommodationType";

export type RegistrationUpdate = Omit<
  Partial<RegistrationForm>,
  RequiredCreateField
> & {
  region?: RegistrationDto["region"];
  settlement?: RegistrationDto["settlement"];
  tshirtSize?: RegistrationDto["tshirtSize"];
  tshirtGender?: RegistrationDto["tshirtGender"];
  transportationType?: RegistrationDto["transportationType"];
  accommodationType?: RegistrationDto["accommodationType"];
  /** Additional participations to drop together with a main category change. */
  removeParticipationIds?: string[];
};

export type RegistrationStatusUpdate = Exclude<
  RegistrationDto["status"],
  "cancelled_by_participant" | "cancelled_by_admin"
>;

/**
 * The written mark of one participation, set through its own endpoint: the one
 * in `categoryId`, or the main participation when it is absent.
 */
export interface CertificateUpdate {
  certificateWritten: boolean;
  categoryId?: string;
}

export type AdminParticipantProfileUpdate = {
  givenName?: string;
  middleName?: string;
  familyName?: string;
  birthdate?: string;
  gender?: "male" | "female";
};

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
  register(eventId: string, form: RegistrationForm): Promise<RegistrationWithAttendanceDto>;
  /** The one participant list, with the caller's field groups. */
  listParticipantRows(
    eventId: string,
    options?: { includeCancelled?: boolean },
  ): Promise<ParticipantListDto>;
  /** The list in the former admin shape, cancelled rows included (`events:admin`). */
  listParticipants(eventId: string): Promise<EventParticipant[]>;
  /** The turn-in roster: one line per participation. */
  listTurnIns(eventId: string): Promise<TurnInParticipantDto[]>;
  /** `categoryId` picks which of the person's participations; absent means the main one. */
  setTurnedIn(id: string, turnedIn: boolean, categoryId?: string): Promise<RegistrationDto>;
  /** `GET /events/:eventId/turn-ins/changes?since=`: only the changed rows. */
  turnInChanges(eventId: string, since?: string): Promise<LiveChangesDto<TurnInChangeDto>>;
  setCertificate(id: string, input: CertificateUpdate): Promise<RegistrationDto>;
  /** `GET /events/:eventId/certificates/changes?since=`: only the changed rows. */
  certificateChanges(
    eventId: string,
    since?: string,
  ): Promise<LiveChangesDto<CertificateChangeDto>>;
  getMine(eventId: string): Promise<RegistrationWithAttendanceDto | null>;
  listMine(): Promise<RegistrationWithAttendanceDto[]>;
  updateMine(
    eventId: string,
    input: RegistrationUpdate,
  ): Promise<RegistrationWithAttendanceDto>;
  cancelMine(eventId: string, reason: string): Promise<RegistrationWithAttendanceDto>;
  adminCancel(id: string, reason?: string): Promise<RegistrationDto>;
  adminUpdate(
    id: string,
    input: RegistrationUpdate,
  ): Promise<RegistrationDto>;
  /** `PATCH /registrations/:id/status` (`events:admin` or `accommodation:admin`). */
  adminSetStatus(
    id: string,
    status: RegistrationStatusUpdate,
  ): Promise<RegistrationDto>;
  adminUpdateProfile(id: string, input: AdminParticipantProfileUpdate): Promise<void>;
  getExportSchema(eventId: string): Promise<ExportSchemaDto>;
  exportParticipants(
    eventId: string,
    input: ExportParticipantsInput,
  ): Promise<Blob>;
  /** The expanded participant table as an Excel workbook (the participant-list permissions). */
  exportParticipantTable(eventId: string, report: ParticipantTableReport): Promise<Blob>;
}
