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
  status?: RegistrationDto["status"];
  attended?: boolean;
}

export interface RegistrationGateway {
  register(eventId: string, form: RegistrationForm): Promise<RegistrationDto>;
  listParticipants(eventId: string): Promise<EventParticipant[]>;
  getMine(eventId: string): Promise<RegistrationDto | null>;
  updateMine(
    eventId: string,
    input: Partial<RegistrationForm>,
  ): Promise<RegistrationDto>;
  cancelMine(eventId: string): Promise<void>;
  adminUpdate(
    id: string,
    input: AdminRegistrationUpdate,
  ): Promise<RegistrationDto>;
}
