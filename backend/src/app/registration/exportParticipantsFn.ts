import {
  DomainError,
  type CategoryRepository,
  type EventRepository,
  type ParticipantDirectory,
  type ParticipationRole,
  type RegistrationRepository,
  type RegistrationStatus,
  type SchoolRepository,
  type SubcategoryRepository,
  type TransportOptionGroupRepository,
  mainParticipation,
} from "../../core";
import { listOperationalParticipantsFn } from "../accommodation/viewFns";
import { generateExcelWorkbook } from "../export/excel-generator";
import {
  participantExportDefinition,
  type ParticipantExportRow,
} from "../export/participant-export-definition";
import { additionalCategoriesOf } from "./listParticipantsFn";
import { mapConcurrent } from "../shared/mapConcurrent";

export class ExportEventNotFoundError extends DomainError {
  readonly status = 404 as const;
  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}

export interface ExportParticipantsFilters {
  roles?: ParticipationRole[];
  status?: RegistrationStatus[];
  attended?: boolean;
  categoryId?: string;
  subcategoryId?: string;
}

export interface ExportParticipantsPayload {
  eventId: string;
  columns?: string[];
  filters?: ExportParticipantsFilters;
}

export type ExportParticipantsDependencies = {
  registrationRepository: RegistrationRepository;
  participantDirectory: ParticipantDirectory;
  schoolRepository: SchoolRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  eventRepository: EventRepository;
  transportOptionGroupRepository: TransportOptionGroupRepository;
} & Parameters<typeof listOperationalParticipantsFn>[1];

export interface ExportParticipantsResult {
  buffer: Uint8Array;
  filename: string;
  rowCount: number;
}

/**
 * Use-case: Resolves all registered participants for an event with their profiles,
 * schools, and categories, filters the records, formats values in Bulgarian,
 * and compiles an Excel (.xlsx) file with custom column selection and ordering.
 */
export async function exportParticipantsFn(
  payload: ExportParticipantsPayload,
  dependencies: ExportParticipantsDependencies,
): Promise<ExportParticipantsResult> {
  const {
    registrationRepository,
    participantDirectory,
    schoolRepository,
    categoryRepository,
    subcategoryRepository,
    eventRepository,
  } = dependencies;

  const event = await eventRepository.get(payload.eventId);
  if (!event) {
    throw new ExportEventNotFoundError(`Състезанието не е намерено: ${payload.eventId}`);
  }

  // 1. Fetch event registrations
  const allRegistrations = await registrationRepository.listByEvent(
    payload.eventId,
  );

  // Accommodation and logistics (hotel, room, coach, arrival, payments); the
  // `attended` filter and column derive from the arrival recorded there.
  const operationalById = new Map(
    (
      await listOperationalParticipantsFn(
        { eventId: payload.eventId },
        dependencies,
      )
    ).participants.map((row) => [row.registration.id, row]),
  );

  // 2. Apply filters
  const filters = payload.filters;
  const filteredRegistrations = allRegistrations.filter((reg) => {
    if (filters?.roles && filters.roles.length > 0) {
      if (!filters.roles.includes(reg.participationRole)) return false;
    }
    if (filters?.status && filters.status.length > 0) {
      if (!filters.status.includes(reg.status)) return false;
    }
    if (filters?.attended !== undefined && filters.attended !== null) {
      const arrived = operationalById.get(reg.id)?.logistics.arrivedAt != null;
      if (arrived !== filters.attended) return false;
    }
    if (filters?.categoryId) {
      if (mainParticipation(reg).categoryId !== filters.categoryId) return false;
    }
    if (filters?.subcategoryId) {
      if (mainParticipation(reg).subcategoryId !== filters.subcategoryId) return false;
    }
    return true;
  });

  // 3. Batch-resolve reference entities
  // 3a. Schools
  const schoolIds = [
    ...new Set(
      filteredRegistrations
        .map((r) => r.schoolId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const schools = await Promise.all(
    schoolIds.map(async (id) => [id, await schoolRepository.get(id)] as const),
  );
  const schoolById = new Map(schools);

  // 3b. Categories
  const categories = await categoryRepository.listByEvent(payload.eventId);
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  // 3c. Subcategories (from all categories of this event)
  const subcategoryLists = await Promise.all(
    categories.map((c) => subcategoryRepository.listByCategory(c.id)),
  );
  const subcategoryById = new Map(
    subcategoryLists.flat().map((sc) => [sc.id, sc]),
  );

  // 3d. Participant Profiles (via Logto directory with single-flight memoization)
  const subjects = [
    ...new Set(filteredRegistrations.map((r) => r.logtoSubject)),
  ];

  await participantDirectory.ensureAllIds(subjects);

  const profiles = await mapConcurrent(
    subjects,
    10,
    async (subject) =>
      [
        subject,
        await participantDirectory.findById(subject).catch(() => null),
      ] as const,
  );
  const profileBySubject = new Map(profiles);

  // 3e. The transport questions' labels.
  const optionLabelById = new Map(
    (
      await dependencies.transportOptionGroupRepository.listByEvent(
        payload.eventId,
      )
    ).map((group) => [group.id, group.label]),
  );
  const transportAnswersOf = (
    answers: Record<string, string> | null,
  ): string =>
    Object.entries(answers ?? {})
      .map(([groupId, choice]) => `${optionLabelById.get(groupId) ?? groupId}: ${choice}`)
      .join("; ");

  // 4. Build export data rows
  const rows: ParticipantExportRow[] = filteredRegistrations.map((registration) => {
    const { categoryId, subcategoryId } = mainParticipation(registration);
    return {
      registration,
      participant: profileBySubject.get(registration.logtoSubject) ?? null,
      school: registration.schoolId ? schoolById.get(registration.schoolId) ?? null : null,
      categoryName: categoryId ? categoryById.get(categoryId)?.name ?? null : null,
      subcategoryName: subcategoryId
        ? subcategoryById.get(subcategoryId)?.name ?? null
        : null,
      additionalCategoryNames: additionalCategoriesOf(
        registration,
        new Map(categories.map((c) => [c.id, c.name])),
      ).map((c) => c.name),
      operational: operationalById.get(registration.id) ?? null,
      transportAnswers: transportAnswersOf(registration.transportationOptions),
    };
  });

  // 5. Generate Excel workbook
  const buffer = await generateExcelWorkbook(participantExportDefinition, rows, {
    selectedColumnIds: payload.columns,
    sheetName: `Участници - ${event.name}`,
  });

  const slug = event.slug || "event";
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `participants-${slug}-${dateStr}.xlsx`;

  return {
    buffer,
    filename,
    rowCount: rows.length,
  };
}
