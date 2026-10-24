import {
  DomainError,
  InvalidDirectoryInputError,
  InvalidSubstitutionError,
  isAtLeastAge,
  normalizeLogtoPhone,
  type AuditLogRepository,
  type BusAssignmentRepository,
  type BusRepository,
  type CategoryRepository,
  type LoggerService,
  type ParticipantDirectory,
  type ParticipantLogisticsRepository,
  type ParticipantPaymentRepository,
  type ParticipantRepository,
  type RegistrationRepository,
  type RoomAssignmentRepository,
  type RoomRepository,
  type SubcategoryRepository,
  type SubstitutionStrategy,
  type TravelGroupOverrideRepository,
  type TravelGroupRepository,
  type UnitOfWork,
} from "../../core";
import {
  substitutionProfileSchema,
  type SubstitutionProfile,
} from "../../core/entities/substitution";
import {
  CancelledOperationalRegistrationError,
  LogisticsRegistrationNotFoundError,
} from "./logisticsFns";
import { RegistrationConflictError } from "../registration/createRegistrationFn";
import { syncParticipantCodeFn } from "../participant/syncParticipantCodeFn";

export class CoachMismatchError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът вече е преместен в друг автобус. Моля, презаредете списъка.",
  ) {
    super(message);
  }
}

export class SourceAlreadyBoardedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът вече е отбелязан като качен или пристигнал",
  ) {
    super(message);
  }
}

export interface SubstituteParticipantPayload {
  eventId: string;
  sourceRegistrationId: string;
  actorSubject: string;
  expectedBusId: string;
  identifier: {
    email?: string;
    phone?: string;
  };
  profile: {
    givenName: string;
    middleName: string;
    familyName: string;
    birthdate: string;
    gender: "male" | "female";
  };
  categoryId: string;
  grade: number;
  confirmBoarded?: boolean;
  now?: Date;
}

export interface SubstituteParticipantDependencies {
  unitOfWork: UnitOfWork;
  participantDirectory: ParticipantDirectory;
  loggerService: LoggerService;
  auditLogRepository: AuditLogRepository;
  registrationRepository: RegistrationRepository;
  participantLogisticsRepository: ParticipantLogisticsRepository;
  busAssignmentRepository: BusAssignmentRepository;
  categoryRepository: CategoryRepository;
  subcategoryRepository: SubcategoryRepository;
  participantRepository?: ParticipantRepository;
  busRepository?: BusRepository;
  travelGroupRepository?: TravelGroupRepository;
  travelGroupOverrideRepository?: TravelGroupOverrideRepository;
  participantPaymentRepository?: ParticipantPaymentRepository;
  roomAssignmentRepository?: RoomAssignmentRepository;
  roomRepository?: RoomRepository;
  substitutionStrategy: SubstitutionStrategy;
}

export interface SubstituteParticipantResult {
  replacementRegistrationId: string;
  affectedEventHotelIds: string[];
  participantCode: string;
  boardedAt: Date;
}

export async function substituteParticipantFn(
  payload: SubstituteParticipantPayload,
  dependencies: SubstituteParticipantDependencies,
): Promise<SubstituteParticipantResult> {
  const {
    eventId,
    sourceRegistrationId,
    actorSubject,
    expectedBusId,
    identifier,
    profile,
    categoryId,
    grade,
  } = payload;
  const now = payload.now ?? new Date();

  // --- Phase 1: Pure Read-Only Pre-validation ---
  const source =
    await dependencies.registrationRepository.get(sourceRegistrationId);
  if (!source || source.eventId !== eventId) {
    throw new LogisticsRegistrationNotFoundError();
  }
  if (
    source.status === "cancelled_by_admin" ||
    source.status === "cancelled_by_participant"
  ) {
    throw new CancelledOperationalRegistrationError();
  }
  if (source.participationRole !== "student") {
    throw new InvalidSubstitutionError("Могат да се заменят само ученици");
  }

  const sourceLogistics =
    await dependencies.participantLogisticsRepository.findByRegistration(
      source.id,
    );
  if (
    sourceLogistics?.boardedAt !== null &&
    sourceLogistics?.boardedAt !== undefined
  ) {
    if (!payload.confirmBoarded) {
      throw new SourceAlreadyBoardedError();
    }
  }
  if (
    sourceLogistics?.arrivedAt !== null &&
    sourceLogistics?.arrivedAt !== undefined
  ) {
    throw new SourceAlreadyBoardedError();
  }

  const sourceBusAssignment =
    await dependencies.busAssignmentRepository.findByRegistration(source.id);
  if (!sourceBusAssignment || sourceBusAssignment.busId !== expectedBusId) {
    throw new CoachMismatchError();
  }

  const profileResult = substitutionProfileSchema.safeParse(profile);
  if (!profileResult.success) {
    throw new InvalidSubstitutionError(
      "Попълнете валидни три имена на кирилица, рождена дата и пол",
    );
  }
  if (isAtLeastAge(profile.birthdate, 20, now)) {
    throw new InvalidSubstitutionError("Учениците трябва да са под 20 години");
  }

  const category = await dependencies.categoryRepository.get(categoryId);
  if (!category || category.eventId !== eventId) {
    throw new InvalidSubstitutionError(
      "Категорията не принадлежи на състезанието",
    );
  }

  const subcategories =
    await dependencies.subcategoryRepository.listByCategory(categoryId);
  const brackets = subcategories.filter(
    (s) =>
      s.categoryId === categoryId &&
      (s.minGrade === null || grade >= s.minGrade) &&
      (s.maxGrade === null || grade <= s.maxGrade),
  );
  if (brackets.length !== 1) {
    throw new InvalidSubstitutionError(
      "Няма еднозначна група за избрания клас",
    );
  }

  const normalizedEmail = identifier.email?.trim().toLowerCase();
  const normalizedPhone = identifier.phone?.trim()
    ? normalizeLogtoPhone(identifier.phone)
    : undefined;

  const preMatch =
    await dependencies.participantDirectory.lookupByExactIdentifier({
      email: normalizedEmail,
      phone: normalizedPhone,
    });
  if (preMatch) {
    if (preMatch.id === source.logtoSubject) {
      throw new InvalidSubstitutionError(
        "Не може да замените участник със самия него",
      );
    }
    const existing =
      await dependencies.registrationRepository.findBySubjectAndEvent(
        preMatch.id,
        eventId,
      );
    if (existing) {
      throw new RegistrationConflictError();
    }
    const adminCancelled =
      await dependencies.registrationRepository.findAdminCancelledBySubjectAndEvent(
        preMatch.id,
        eventId,
      );
    if (adminCancelled) {
      throw new RegistrationConflictError(
        "Регистрацията ви е отказана от организаторите и не можете да се регистрирате отново за това състезание",
      );
    }
  }

  // --- Phase 2: External Logto Calls & Authoritative Profile Completion ---
  let user = preMatch;
  let creationOutcome: "created" | "reused" = "reused";

  if (!user) {
    if (!normalizedEmail || !normalizedPhone) {
      throw new InvalidDirectoryInputError(
        "Имейлът и телефонът са задължителни за нов профил",
      );
    }
    const created = await dependencies.participantDirectory.createUser({
      email: normalizedEmail,
      phone: normalizedPhone,
      profile,
    });
    user = created.profile;
    creationOutcome = created.created ? "created" : "reused";
  }

  if (creationOutcome === "reused") {
    await dependencies.participantDirectory.patchById(user.id, profile);
    const fresh = dependencies.participantDirectory.findByIdFresh
      ? await dependencies.participantDirectory.findByIdFresh(user.id)
      : await dependencies.participantDirectory.findById(user.id);
    if (fresh) user = fresh;
  }

  const authoritativeParsed = substitutionProfileSchema.safeParse({
    givenName: user.givenName,
    middleName: user.middleName,
    familyName: user.familyName,
    birthdate: user.birthdate,
    gender: user.gender,
  });
  if (!authoritativeParsed.success) {
    throw new InvalidSubstitutionError(
      "Профилът трябва да съдържа три имена, рождена дата и пол",
    );
  }
  const authoritativeProfile: SubstitutionProfile = authoritativeParsed.data;

  if (user.id === source.logtoSubject) {
    throw new InvalidSubstitutionError(
      "Не може да замените участник със самия него",
    );
  }
  if (isAtLeastAge(authoritativeProfile.birthdate, 20, now)) {
    throw new InvalidSubstitutionError("Учениците трябва да са под 20 години");
  }

  const replacementSubject = user.id;

  // --- Phase 3 & Phase 4: Serializable DB Transaction & Truthful Error Persistence ---
  try {
    const commitResult = await dependencies.unitOfWork.run(
      async (scope) => {
        // Full re-checks against fresh DB state
        const freshSource = await scope.registrationRepository.get(source.id);
        if (!freshSource || freshSource.eventId !== eventId) {
          throw new LogisticsRegistrationNotFoundError();
        }
        if (
          freshSource.status === "cancelled_by_admin" ||
          freshSource.status === "cancelled_by_participant"
        ) {
          throw new CancelledOperationalRegistrationError();
        }
        if (freshSource.participationRole !== "student") {
          throw new InvalidSubstitutionError("Могат да се заменят само ученици");
        }

        const freshLogistics =
          await scope.participantLogisticsRepository.findByRegistration(
            source.id,
          );
        if (
          freshLogistics?.boardedAt !== null &&
          freshLogistics?.boardedAt !== undefined
        ) {
          if (!payload.confirmBoarded) {
            throw new SourceAlreadyBoardedError();
          }
        }
        if (
          freshLogistics?.arrivedAt !== null &&
          freshLogistics?.arrivedAt !== undefined
        ) {
          throw new SourceAlreadyBoardedError();
        }

        const freshBusAssignment =
          await scope.busAssignmentRepository.findByRegistration(source.id);
        if (
          !freshBusAssignment ||
          freshBusAssignment.busId !== expectedBusId
        ) {
          throw new CoachMismatchError();
        }

        const freshEnrolled =
          await scope.registrationRepository.findBySubjectAndEvent(
            replacementSubject,
            eventId,
          );
        if (freshEnrolled) {
          throw new RegistrationConflictError();
        }

        const freshAdminCancelled =
          await scope.registrationRepository.findAdminCancelledBySubjectAndEvent(
            replacementSubject,
            eventId,
          );
        if (freshAdminCancelled) {
          throw new RegistrationConflictError(
            "Регистрацията ви е отказана от организаторите и не можете да се регистрирате отново за това състезание",
          );
        }

        const freshCategory = await scope.categoryRepository.get(categoryId);
        if (!freshCategory || freshCategory.eventId !== eventId) {
          throw new InvalidSubstitutionError(
            "Категорията не принадлежи на състезанието",
          );
        }

        const freshSubcats =
          await scope.subcategoryRepository.listByCategory(categoryId);
        const freshBrackets = freshSubcats.filter(
          (s) =>
            s.categoryId === categoryId &&
            (s.minGrade === null || grade >= s.minGrade) &&
            (s.maxGrade === null || grade <= s.maxGrade),
        );
        if (freshBrackets.length !== 1) {
          throw new InvalidSubstitutionError(
            "Няма еднозначна група за избрания клас",
          );
        }

        // Local DB provisioning & unique code allocation (R1)
        await scope.participantRepository.ensure(replacementSubject);
        const participantCode =
          await scope.participantRepository.ensureCode(replacementSubject);

        // Build replacement registration using Strategy
        const strategy = dependencies.substitutionStrategy;
        const registrationData = strategy.createRegistration({
          source: freshSource,
          replacementSubject,
          participantCode,
          profile: authoritativeProfile,
          selection: { categoryId, grade },
          category: freshCategory,
          subcategories: freshSubcats,
          today: now,
        });

        const replacement =
          await scope.registrationRepository.create(registrationData);

        // Cancel source with snapshot metadata (R1, F6)
        const bus = await scope.busRepository.get(expectedBusId);
        const sourceOverride =
          await scope.travelGroupOverrideRepository.findByRegistration(
            source.id,
          );
        let sourceGroupId = "none";
        let sourceGroupName = "none";
        if (sourceOverride) {
          const g = await scope.travelGroupRepository.get(
            sourceOverride.travelGroupId,
          );
          if (g) {
            sourceGroupId = g.id;
            sourceGroupName = g.name;
          }
        } else if (freshSource.schoolId) {
          const g =
            await scope.travelGroupRepository.findByEventAndSchool(
              eventId,
              freshSource.schoolId,
            );
          if (g) {
            sourceGroupId = g.id;
            sourceGroupName = g.name;
          }
        } else {
          const g =
            await scope.travelGroupRepository.findByOwnerRegistration(
              source.id,
            );
          if (g) {
            sourceGroupId = g.id;
            sourceGroupName = g.name;
          }
        }

        const newParticipantName = [
          authoritativeProfile.givenName,
          authoritativeProfile.middleName,
          authoritativeProfile.familyName,
        ]
          .filter(Boolean)
          .join(" ");

        const cancellationReason = `Заменен от ${newParticipantName} (${participantCode}) [ref:${replacement.id};bus:${expectedBusId}|${encodeURIComponent(bus?.name ?? "")};group:${sourceGroupId}|${encodeURIComponent(sourceGroupName)}${payload.confirmBoarded ? ";boarded_override:true" : ""}]`;

        await scope.registrationRepository.cancelWithSubstitutionMetadata(
          source.id,
          {
            cancellationReason,
            cancelledAt: now,
            cancelledBySubject: actorSubject,
          },
        );

        // Assign coach with pinned manual assignment
        await scope.busAssignmentRepository.assign({
          eventId,
          registrationId: replacement.id,
          busId: expectedBusId,
          source: "manual",
          pinned: true,
          runId: null,
        });

        // Copy travel group override
        if (sourceOverride) {
          await scope.travelGroupOverrideRepository.set({
            registrationId: replacement.id,
            travelGroupId: sourceOverride.travelGroupId,
          });
        }

        // Copy payments
        const sourcePayment =
          await scope.participantPaymentRepository.findByRegistration(
            source.id,
          );
        if (sourcePayment) {
          await scope.participantPaymentRepository.upsertState({
            eventId,
            registrationId: replacement.id,
            accommodationStatus: sourcePayment.accommodationStatus,
            transportAdvanceStatus: sourcePayment.transportAdvanceStatus,
            transportOnBusStatus: sourcePayment.transportOnBusStatus,
            recordedBy: sourcePayment.recordedBy,
          });
        }

        // Room transfer/vacate resolution
        const affectedEventHotelIds: string[] = [];
        const sourceRoomAssignment =
          await scope.roomAssignmentRepository.findByRegistration(source.id);
        if (sourceRoomAssignment) {
          const room = await scope.roomRepository.get(
            sourceRoomAssignment.roomId,
          );
          if (room) {
            affectedEventHotelIds.push(room.eventHotelId);
          }
          const sourceGender = freshSource.tshirtGender;
          const roomRes = strategy.resolveRoom(
            sourceGender,
            authoritativeProfile.gender,
            sourceRoomAssignment.roomId,
          );
          if (roomRes.removeSourceAssignment) {
            await scope.roomAssignmentRepository.deleteByRegistrations([
              source.id,
            ]);
          }
          if (roomRes.replacementRoomId) {
            await scope.roomAssignmentRepository.assign({
              registrationId: replacement.id,
              roomId: roomRes.replacementRoomId,
            });
          }
        }

        // Stamp logistics
        await scope.participantLogisticsRepository.upsertState({
          eventId,
          registrationId: replacement.id,
          boardedAt: now,
          willAttend: true,
        });
        await scope.participantLogisticsRepository.upsertState({
          eventId,
          registrationId: source.id,
          willAttend: false,
          boardedAt: null,
        });

        return {
          replacementRegistrationId: replacement.id,
          affectedEventHotelIds,
          participantCode,
          boardedAt: now,
        };
      },
      { isolationLevel: "serializable" },
    );

    // Phase 4 Success: best-effort sync participant code
    void syncParticipantCodeFn(
      { subject: replacementSubject, code: commitResult.participantCode },
      {
        participantDirectory: dependencies.participantDirectory,
        loggerService: dependencies.loggerService,
      },
    );

    return commitResult;
  } catch (error) {
    // Phase 4 Failure: record explicit failure event in audit log outside the transaction (F7)
    try {
      await dependencies.auditLogRepository.record({
        eventId,
        registrationId: sourceRegistrationId,
        actorSubject,
        actorKind: "user",
        method: "POST",
        route: "/events/:eventId/participants/:registrationId/substitute",
        params: { eventId, registrationId: sourceRegistrationId },
        body: {
          replacementSubject,
          creationOutcome,
          externalWriteStage: "logto_completed",
          failureReason: error instanceof Error ? error.message : String(error),
        },
        status: error instanceof DomainError ? error.status : 500,
      });
    } catch (auditError) {
      dependencies.loggerService.error({
        message: "Failed to record substitution failure in audit repository",
        error:
          auditError instanceof Error ? auditError.message : String(auditError),
      });
    }

    throw error;
  }
}
