import {
  DomainError,
  InvalidDirectoryInputError,
  InvalidSubstitutionError,
  normalizeLogtoPhone,
  profileGender,
  type AuditLogRepository,
  type BusAssignmentRepository,
  type BusRepository,
  type CategoryLabelRepository,
  type CategoryRepository,
  type LoggerService,
  type ParticipantDirectory,
  type ParticipantProfile,
  type Registration,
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
import type {
  RegistrationCompletion,
  SubstitutionLookup,
  SubstitutionNewcomer,
  SubstitutionPlace,
} from "../../core/entities/substitution";
import {
  CancelledOperationalRegistrationError,
  LogisticsRegistrationNotFoundError,
} from "./logisticsFns";
import { RegistrationConflictError } from "../registration/createRegistrationFn";
import { syncParticipantCodeFn } from "../participant/syncParticipantCodeFn";
import {
  resolveCompletion,
  writeCompletedProfile,
  type ResolvedCompletion,
} from "./registrationCompletionFns";

export class CoachMismatchError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът вече е преместен в друг автобус. Моля, презаредете списъка.",
  ) {
    super(message);
  }
}

/** At the Registry only those who mark arrivals substitute. */
export class RegistrySubstitutionAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Нямате права за замяна на регистратурата") {
    super(message);
  }
}

/** A new account was asked for, but the e-mail or phone already has one. */
export class NewcomerAccountExistsError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Вече има профил с този имейл или телефон. Потърсете го.",
  ) {
    super(message);
  }
}

/** The absent participant is marked aboard: replacing them needs confirmBoarded. */
export class SourceAlreadyBoardedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Отсъстващият ученик вече е отбелязан като качен в автобуса. Потвърдете, че го заменяте.",
  ) {
    super(message);
  }
}

/** The absent participant has arrived at the Registry, so is not absent. */
export class SourceAlreadyArrivedError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Отсъстващият ученик вече е отбелязан като дошъл на регистратурата и не може да бъде заменен. Ако това е грешка, първо сменете статуса му.",
  ) {
    super(message);
  }
}

/** Someone who has turned in work cannot be replaced until the turn-in is removed. */
export class SourceTurnedInError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът вече е предал и не може да бъде заменен. Първо махнете предаването.",
  ) {
    super(message);
  }
}

export interface SubstituteParticipantPayload {
  eventId: string;
  sourceRegistrationId: string;
  actorSubject: string;
  /** On the coach the newcomer boards; at the Registry they arrive (ADR 0011). */
  at: SubstitutionPlace;
  /** The source's coach as the screen saw it; checked on the coach. */
  expectedBusId?: string | null;
  newcomer: SubstitutionNewcomer;
  /** The rest of the registration; required at the Registry. */
  completion?: RegistrationCompletion;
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
  categoryLabelRepository: CategoryLabelRepository;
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
  /** Set on the coach. */
  boardedAt: Date | null;
  /** Set at the Registry. */
  arrivedAt: Date | null;
}

/**
 * The account behind one exact value (ADR 0011): an e-mail, a phone, a
 * 5-digit participant code or a Logto ID. Never a part of one, so whoever
 * substitutes sees only the person they already know a contact of.
 */
export async function findSubstitutionNewcomerFn(
  payload: { eventId: string; query: string },
  dependencies: {
    participantDirectory: Pick<
      ParticipantDirectory,
      "findById" | "lookupByExactIdentifier"
    >;
    participantRepository?: Pick<ParticipantRepository, "findByCode">;
    registrationRepository: Pick<
      RegistrationRepository,
      "findBySubjectAndEvent" | "findAdminCancelledBySubjectAndEvent"
    >;
  },
): Promise<SubstitutionLookup> {
  const query = payload.query.trim();
  const directory = dependencies.participantDirectory;
  let profile: ParticipantProfile | null = null;
  if (query.includes("@")) {
    profile = await directory.lookupByExactIdentifier({ email: query });
  } else if (/^\d{5}$/.test(query)) {
    const participant =
      await dependencies.participantRepository?.findByCode(query);
    profile = participant
      ? await directory.findById(participant.logtoSubject)
      : null;
  } else if (/^\+?[\d\s\-()]{6,}$/.test(query)) {
    profile = await directory.lookupByExactIdentifier({ phone: query });
  } else if (/^[A-Za-z0-9_-]{6,64}$/.test(query)) {
    profile = await directory.findById(query);
  }
  if (!profile) return { found: false };

  const registrations = dependencies.registrationRepository;
  const alreadyRegistered = Boolean(
    (await registrations.findBySubjectAndEvent(profile.id, payload.eventId)) ??
      (await registrations.findAdminCancelledBySubjectAndEvent(
        profile.id,
        payload.eventId,
      )),
  );
  return {
    found: true,
    subject: profile.id,
    profile: {
      givenName: profile.givenName || null,
      middleName: profile.middleName || null,
      familyName: profile.familyName || null,
      birthdate: profile.birthdate || null,
      gender: profileGender(profile.gender),
      email: profile.email,
      phone: profile.phone,
    },
    alreadyRegistered,
  };
}

/**
 * A found account gets the two names it lacks and, with a completion, the
 * profile fields it lacks; what it has is never overwritten (ADR 0011).
 */
async function completeFoundAccount(
  user: ParticipantProfile,
  newcomer: { givenName?: string; familyName?: string },
  completed: ResolvedCompletion | null,
  directory: ParticipantDirectory,
): Promise<ParticipantProfile> {
  const givenName = user.givenName || newcomer.givenName!;
  const familyName = user.familyName || newcomer.familyName!;
  const middleName = user.middleName || completed?.profile.middleName || null;
  if (givenName !== user.givenName || familyName !== user.familyName) {
    await directory.renameById(user.id, {
      name: [givenName, middleName, familyName].filter(Boolean).join(" "),
      givenName,
      familyName,
    });
  }
  if (completed) {
    await writeCompletedProfile(
      user.id,
      { givenName, familyName },
      completed.profile,
      directory,
    );
  }
  return { ...user, givenName, familyName, ...completed?.profile };
}

const NO_PROFILE = { middleName: null, birthdate: null, gender: null };

async function resolveCompletionFor(
  completion: RegistrationCompletion,
  source: Registration,
  profile: { middleName: string | null; birthdate: string | null; gender: string | null },
  repositories: Pick<
    SubstituteParticipantDependencies,
    "categoryRepository" | "categoryLabelRepository" | "subcategoryRepository"
  >,
  today: Date,
): Promise<ResolvedCompletion> {
  return resolveCompletion(completion, {
    registration: source,
    profile,
    category: await repositories.categoryRepository.get(completion.categoryId),
    subcategories: await repositories.subcategoryRepository.listByCategory(
      completion.categoryId,
    ),
    labels: await repositories.categoryLabelRepository.listByCategory(
      completion.categoryId,
    ),
    today,
  });
}

/**
 * A Substitution (ADR 0011): the newcomer takes the source's place. On the
 * coach only an account is needed and they count as boarded; the rest follows
 * as an Incomplete registration. At the Registry the completion comes along
 * and they count as arrived, with or without a coach.
 */
export async function substituteParticipantFn(
  payload: SubstituteParticipantPayload,
  dependencies: SubstituteParticipantDependencies,
): Promise<SubstituteParticipantResult> {
  const { eventId, sourceRegistrationId, actorSubject, at, newcomer } = payload;
  const expectedBusId = payload.expectedBusId ?? null;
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
  if (source.participations.some((p) => p.turnedInAt !== null)) {
    throw new SourceTurnedInError();
  }
  if (source.participationRole !== "student") {
    throw new InvalidSubstitutionError("Могат да се заменят само ученици");
  }
  if (at === "registry" && !payload.completion) {
    throw new InvalidSubstitutionError(
      "На регистратурата се попълва цялата регистрация",
    );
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
    throw new SourceAlreadyArrivedError();
  }

  const sourceBusAssignment =
    await dependencies.busAssignmentRepository.findByRegistration(source.id);
  if (
    at === "coach" &&
    (!sourceBusAssignment || sourceBusAssignment.busId !== expectedBusId)
  ) {
    throw new CoachMismatchError();
  }

  let user: ParticipantProfile | null = null;
  if ("subject" in newcomer) {
    const directory = dependencies.participantDirectory;
    user = directory.findByIdFresh
      ? await directory.findByIdFresh(newcomer.subject)
      : await directory.findById(newcomer.subject);
    if (!user) throw new InvalidSubstitutionError("Профилът не е намерен");
    if (
      !(user.givenName || newcomer.givenName) ||
      !(user.familyName || newcomer.familyName)
    ) {
      throw new InvalidSubstitutionError(
        "Попълнете собственото име и фамилията на заместника",
      );
    }
  } else {
    const taken = await dependencies.participantDirectory.findByIdentifiers({
      email: newcomer.email,
      phone: newcomer.phone,
    });
    if (taken.length > 0) throw new NewcomerAccountExistsError();
  }

  if (user) {
    if (user.id === source.logtoSubject) {
      throw new InvalidSubstitutionError(
        "Не може да замените участник със самия него",
      );
    }
    const existing =
      await dependencies.registrationRepository.findBySubjectAndEvent(
        user.id,
        eventId,
      );
    if (existing) {
      throw new RegistrationConflictError();
    }
    const adminCancelled =
      await dependencies.registrationRepository.findAdminCancelledBySubjectAndEvent(
        user.id,
        eventId,
      );
    if (adminCancelled) {
      throw new RegistrationConflictError(
        "Регистрацията ви е отказана от организаторите и не можете да се регистрирате отново за това състезание",
      );
    }
  }

  const completed = payload.completion
    ? await resolveCompletionFor(
        payload.completion,
        source,
        user ?? NO_PROFILE,
        dependencies,
        now,
      )
    : null;

  // --- Phase 2: External Logto Calls ---
  let creationOutcome: "created" | "reused" = "reused";
  if (!user && !("subject" in newcomer)) {
    if (!newcomer.email || !newcomer.phone) {
      throw new InvalidDirectoryInputError(
        "Имейлът и телефонът са задължителни за нов профил",
      );
    }
    const created = await dependencies.participantDirectory.createUser({
      email: newcomer.email.trim().toLowerCase(),
      phone: normalizeLogtoPhone(newcomer.phone),
      profile: {
        givenName: newcomer.givenName,
        familyName: newcomer.familyName,
        ...completed?.profile,
      },
    });
    user = created.profile;
    creationOutcome = created.created ? "created" : "reused";
  } else if (user && "subject" in newcomer) {
    user = await completeFoundAccount(
      user,
      newcomer,
      completed,
      dependencies.participantDirectory,
    );
  }
  if (!user) throw new InvalidSubstitutionError("Профилът не е намерен");

  const replacementSubject = user.id;
  const newParticipantName = [
    user.givenName,
    user.middleName || completed?.profile.middleName,
    user.familyName,
  ]
    .filter(Boolean)
    .join(" ");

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
        if (freshSource.participations.some((p) => p.turnedInAt !== null)) {
          throw new SourceTurnedInError();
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
          throw new SourceAlreadyArrivedError();
        }

        const freshBusAssignment =
          await scope.busAssignmentRepository.findByRegistration(source.id);
        if (
          at === "coach" &&
          (!freshBusAssignment || freshBusAssignment.busId !== expectedBusId)
        ) {
          throw new CoachMismatchError();
        }
        const busId =
          at === "coach" ? expectedBusId : (freshBusAssignment?.busId ?? null);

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

        // The category may have changed since the pre-check.
        const freshCompletion = payload.completion
          ? await resolveCompletionFor(
              payload.completion,
              freshSource,
              {
                middleName:
                  user.middleName || completed?.profile.middleName || null,
                birthdate: user.birthdate || completed?.profile.birthdate || null,
                gender: user.gender || completed?.profile.gender || null,
              },
              scope,
              now,
            )
          : null;

        // Local DB provisioning & unique code allocation (R1)
        await scope.participantRepository.ensure(replacementSubject);
        const participantCode =
          await scope.participantRepository.ensureCode(replacementSubject);

        // Build replacement registration using Strategy
        const strategy = dependencies.substitutionStrategy;
        const registrationData = {
          ...strategy.createRegistration({
            source: freshSource,
            replacementSubject,
            participantCode,
          }),
          ...freshCompletion?.registration,
        };

        // The newcomer's own category and bracket come with a completion;
        // without one the main participation starts empty (ADR 0011).
        const replacement = await scope.registrationRepository.create({
          ...registrationData,
          mainParticipation: {
            categoryId: freshCompletion?.participation.categoryId ?? null,
            subcategoryId: freshCompletion?.participation.subcategoryId ?? null,
            categoryLabelId: freshCompletion?.participation.categoryLabelId ?? null,
          },
        });

        // Cancel source with snapshot metadata (R1, F6)
        const bus = busId ? await scope.busRepository.get(busId) : null;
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

        const cancellationReason = `Заменен от ${newParticipantName} (${participantCode}) [ref:${replacement.id};bus:${busId ?? "none"}|${busId ? encodeURIComponent(bus?.name ?? "") : "none"};group:${sourceGroupId}|${encodeURIComponent(sourceGroupName)}${payload.confirmBoarded ? ";boarded_override:true" : ""}]`;

        await scope.registrationRepository.cancelWithSubstitutionMetadata(
          source.id,
          {
            cancellationReason,
            cancelledAt: now,
            cancelledBySubject: actorSubject,
          },
        );

        // The newcomer keeps the coach, pinned, so a re-run does not move them.
        if (busId) {
          await scope.busAssignmentRepository.assign({
            eventId,
            registrationId: replacement.id,
            busId,
            source: "manual",
            pinned: true,
            runId: null,
          });
        }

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
            profileGender(user.gender ?? completed?.profile.gender),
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

        // Stamp logistics: boarded on the coach, arrived at the Registry.
        await scope.participantLogisticsRepository.upsertState({
          eventId,
          registrationId: replacement.id,
          willAttend: true,
          ...(at === "coach"
            ? { boardedAt: now, boardedBy: actorSubject }
            : { arrivedAt: now, arrivedBy: actorSubject }),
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
          boardedAt: at === "coach" ? now : null,
          arrivedAt: at === "registry" ? now : null,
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
