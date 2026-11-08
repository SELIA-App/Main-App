import type {
  EventParticipant,
  ParticipantListDto,
  ParticipantProfileDto,
  ParticipantRowDto,
  RegistrationWithAttendanceDto,
  TurnInParticipantDto,
} from "@/core/entities";
import type {
  OperationalParticipantDto,
  OperationalViewDto,
} from "@/core/entities/accommodation";
import { type ApiClient, unwrap } from "../apiClient";

/**
 * The one participant list (`GET /events/:eventId/participants`). The screens
 * still read the shapes of the endpoints it replaced, so the gateways adapt
 * its rows here; a group the caller lacks comes out as nulls/defaults.
 */
export async function fetchParticipantList(
  api: ApiClient,
  eventId: string,
  includeCancelled = false,
): Promise<ParticipantListDto> {
  return (await unwrap(
    api.events[":eventId"].participants.$get({
      param: { eventId },
      query: includeCancelled ? { includeCancelled: "true" } : {},
    }),
  )) as ParticipantListDto;
}

function toProfile(row: ParticipantRowDto): ParticipantProfileDto {
  return {
    id: row.admin?.logtoSubject ?? row.id,
    username: row.personal?.username ?? null,
    email: row.personal?.email ?? null,
    phone: row.travel?.phone ?? null,
    name: row.basics.name,
    givenName: row.basics.givenName,
    middleName: row.basics.middleName,
    familyName: row.basics.familyName,
    birthdate: row.personal?.birthdate ?? null,
    gender: row.personal?.gender ?? null,
    githubUsername: null,
    discordId: null,
    avatar: null,
    customData: row.personal?.teacherSubject
      ? { teacherSubject: row.personal.teacherSubject }
      : {},
  };
}

function toRegistration(
  row: ParticipantRowDto,
  eventId: string,
): RegistrationWithAttendanceDto & { participantGroupId: string | null } {
  const { basics, travel, accommodation, personal, certificates, turnIn, admin } =
    row;
  return {
    id: row.id,
    code: basics.code,
    logtoSubject: admin?.logtoSubject ?? "",
    eventId,
    participationRole: basics.participationRole,
    categoryId: basics.categoryId,
    subcategoryId: basics.subcategoryId,
    grade: basics.grade,
    schoolId: basics.school?.id ?? null,
    participantGroupId: admin?.participantGroupId ?? null,
    region: personal?.region ?? null,
    settlement: basics.settlement,
    diet: personal?.diet ?? null,
    tshirtSize: personal?.tshirtSize ?? null,
    tshirtGender: personal?.tshirtGender ?? null,
    guardianType: personal?.guardianType ?? null,
    parentName: personal?.parentName ?? null,
    parentPhoneNumber: personal?.parentPhoneNumber ?? null,
    guardianName: personal?.guardianName ?? null,
    guardianPhoneNumber: personal?.guardianPhoneNumber ?? null,
    guardianSubject: travel?.guardian?.subject ?? null,
    payment: personal?.payment ?? null,
    transportationType: travel?.transportationType ?? null,
    transportationOptions: travel?.transportationOptions ?? null,
    accommodationType: accommodation?.accommodationType ?? null,
    attended: admin?.attended ?? false,
    certificateWritten: certificates?.certificateWritten ?? false,
    handwrittenCertificate: certificates?.handwrittenCertificate ?? false,
    turnedInAt: turnIn?.turnedInAt ?? null,
    status: basics.status,
    cancellationReason:
      admin?.cancellationReason ??
      accommodation?.cancellationReason ??
      travel?.cancellationReason ??
      null,
    cancelledAt: admin?.cancelledAt ?? null,
    cancelledBySubject: admin?.cancelledBySubject ?? null,
    createdAt: admin?.createdAt ?? "",
    updatedAt: admin?.updatedAt ?? "",
  };
}

/** The shape of the former events participant list. */
export function toEventParticipant(
  row: ParticipantRowDto,
  eventId: string,
): EventParticipant {
  const cancelledByName = row.admin?.cancelledByName ?? null;
  return {
    registration: toRegistration(row, eventId),
    row,
    participant: toProfile(row),
    cancellationActor:
      cancelledByName && row.admin?.cancelledBySubject
        ? {
            ...toProfile(row),
            id: row.admin.cancelledBySubject,
            name: cancelledByName,
            username: null,
            email: null,
            phone: null,
            customData: {},
          }
        : null,
  };
}

export function toOperationalParticipant(
  row: ParticipantRowDto,
  eventId: string,
): OperationalParticipantDto {
  const { travel, accommodation, personal } = row;
  return {
    registration: toRegistration(row, eventId),
    participant: toProfile(row),
    guardian: travel?.guardian
      ? {
          subject: travel.guardian.subject,
          name: travel.guardian.name,
          phone: personal?.guardianPhone ?? null,
        }
      : null,
    incomplete: travel?.incomplete ?? false,
    school: row.basics.school,
    travelGroup: accommodation?.travelGroup ?? null,
    hotel: travel?.hotel ?? null,
    room: accommodation?.room ?? null,
    bus: travel?.bus ?? null,
    logistics: {
      willAttend: accommodation?.willAttend ?? travel?.willAttend ?? true,
      boardedAt: travel?.boardedAt ?? null,
      arrivedAt: accommodation?.arrivedAt ?? null,
      badgeIssuedAt: accommodation?.badgeIssuedAt ?? null,
      status:
        accommodation?.arrivalStatus ??
        (travel?.willAttend === false
          ? "not_coming"
          : travel?.boardedAt
            ? "boarded"
            : "not_boarded"),
      callStatus: accommodation?.callStatus ?? "not_called",
      logisticsCallStatus: travel?.logisticsCallStatus ?? "not_called",
      note: accommodation?.note ?? null,
    },
    payment: {
      accommodationStatus: accommodation?.accommodationStatus ?? null,
      transportAdvanceStatus: travel?.transportAdvanceStatus ?? null,
      transportOnBusStatus: travel?.transportOnBusStatus ?? null,
    },
  };
}

/** The shape of the former accommodation projection. */
export function toOperationalView(
  rows: ParticipantRowDto[],
  eventId: string,
  historicalRows: ParticipantRowDto[] = [],
): OperationalViewDto {
  const activeRows: ParticipantRowDto[] = [];
  const substitutedRows: ParticipantRowDto[] = [...historicalRows];

  for (const row of rows) {
    if (row.basics.status.startsWith("cancelled")) {
      substitutedRows.push(row);
    } else {
      activeRows.push(row);
    }
  }

  const participants = activeRows.map((row) =>
    toOperationalParticipant(row, eventId),
  );
  const historicalSubstitutions = substitutedRows.map((row) =>
    toOperationalParticipant(row, eventId),
  );

  return {
    participants,
    historicalSubstitutions,
    totals: {
      total: participants.length,
      willAttend: participants.filter((p) => p.logistics.willAttend).length,
      notComing: participants.filter((p) => !p.logistics.willAttend).length,
      boarded: participants.filter((p) => p.logistics.boardedAt !== null).length,
      arrived: participants.filter((p) => p.logistics.arrivedAt !== null).length,
      badgesIssued: participants.filter(
        (p) => p.logistics.badgeIssuedAt !== null,
      ).length,
      needAccommodation: participants.filter(
        (p) => p.registration.accommodationType === "organized",
      ).length,
      organisedTransport: participants.filter(
        (p) =>
          p.registration.transportationType !== null &&
          p.registration.transportationType !== "personal",
      ).length,
    },
  };
}

/** The shape of the former turn-in roster. */
export function toTurnInParticipant(row: ParticipantRowDto): TurnInParticipantDto {
  return {
    registrationId: row.id,
    code: row.basics.code,
    fullName: [row.basics.givenName, row.basics.middleName, row.basics.familyName]
      .filter((part): part is string => Boolean(part))
      .join(" "),
    categoryId: row.basics.categoryId,
    subcategoryId: row.basics.subcategoryId,
    turnedInAt: row.turnIn?.turnedInAt ?? null,
    attended: row.turnIn?.attended ?? false,
    willAttend: row.turnIn?.willAttend ?? true,
    participantGroup: row.turnIn?.participantGroup ?? null,
  };
}
