import type {
  EventParticipant,
  RegistrationDto,
  RegistrationForm,
} from "../../entities";

export interface AdminRegistrationUpdate {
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
