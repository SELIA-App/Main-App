import {
  DomainError,
  InvalidDirectoryInputError,
  isAtLeastAge,
  normalizeLogtoPhone,
  participantRegistrationProfileSchema,
  type CategoryLabelRepository,
  type CategoryRepository,
  type DeskParticipantBody,
  type EventRepository,
  type ParticipantDirectory,
  type ParticipantProfile,
  type Registration,
  type RegistrationRepository,
  type SubcategoryRepository,
  type UnitOfWork,
} from "../../core";
import { assertTransportOptionsFn } from "../accommodation/transportOptionFns";
import { assertMainLabelIdAllowedFn } from "../category/categoryLabelRule";
import {
  assertMainCategoryAllowed,
  assertMainCategoryFitsRole,
} from "../category/mainCategoryRule";
import { bracketsForGrade } from "../subcategory/gradeBrackets";
import {
  assertPaymentFieldsAllowed,
  setArrivalStatusFn,
  setParticipantPaymentFn,
} from "../accommodation/logisticsFns";
import { EventNotFoundError, RegistrationConflictError } from "./createRegistrationFn";

/** A desk-created participant breaks a rule the self-registration form has too. */
export class StaffParticipantRuleError extends DomainError {
  readonly status = 400 as const;
}

/** Only the arrivals desk and the accommodation admin may mark someone arrived. */
export class StaffArrivalAccessError extends DomainError {
  readonly status = 403 as const;
  constructor(message = "Нямате права да отбелязвате пристигане") {
    super(message);
  }
}

const ARRIVAL_PERMISSIONS = ["accommodation:arrivals", "accommodation:admin"];

const completeProfileSchema = participantRegistrationProfileSchema.omit({
  customData: true,
});

interface Payload {
  eventId: string;
  actor: string;
  /** The caller's permissions. */
  scopes: readonly string[];
  body: DeskParticipantBody;
  now?: Date;
}

interface Dependencies {
  unitOfWork: UnitOfWork;
  participantDirectory: ParticipantDirectory;
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
  subcategoryRepository: SubcategoryRepository;
  registrationRepository: RegistrationRepository;
}

export interface StaffCreatedParticipant {
  registration: Registration;
  /** True when a new sign-in account was made, false when an existing one was reused. */
  accountCreated: boolean;
}

/**
 * Staff register a participant on the spot (legacy "Добави участник"). The
 * account is found by exact e-mail or phone, otherwise created in Logto; an
 * existing complete profile is never overwritten. The confirmed registration,
 * and optionally arrival and the two desk payment fields, are written in one
 * transaction. Permissions that apply to part of the body (arrival, payment
 * fields) are checked before anything is written, Logto included.
 */
export async function createParticipantByStaffFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<StaffCreatedParticipant> {
  const { eventId, actor, scopes, body } = payload;
  const now = payload.now ?? new Date();
  const { form, payment } = body;

  if (
    body.markArrived &&
    !ARRIVAL_PERMISSIONS.some((permission) => scopes.includes(permission))
  ) {
    throw new StaffArrivalAccessError();
  }
  assertPaymentFieldsAllowed(payment ?? {}, scopes);

  const email = body.identifier.email?.trim().toLowerCase() || undefined;
  const phone = body.identifier.phone?.trim()
    ? normalizeLogtoPhone(body.identifier.phone)
    : undefined;
  if (!email && !phone) {
    throw new InvalidDirectoryInputError(
      "Въведете поне един идентификатор (имейл или телефон)",
    );
  }

  const existingAccount = await dependencies.participantDirectory.lookupByExactIdentifier({
    email,
    phone,
  });
  const profile = effectiveProfile(existingAccount, body.profile);
  assertRoleRules(form, profile.birthdate, now);

  if (!(await dependencies.eventRepository.get(eventId))) {
    throw new EventNotFoundError();
  }
  assertMainCategoryFitsRole(form);
  const subcategoryId = await resolveCategory(eventId, form, dependencies);

  if (existingAccount) {
    await assertNotRegistered(existingAccount.id, eventId, dependencies);
  }

  const { account, accountCreated } = await ensureAccount(
    existingAccount,
    { email, phone, profile },
    dependencies.participantDirectory,
  );

  const registration = await dependencies.unitOfWork.run(
    async (scope) => {
      await assertNotRegistered(account.id, eventId, scope);
      await assertTransportOptionsFn(
        {
          eventId,
          transportationType: form.transportationType,
          transportationOptions: form.transportationOptions,
          enforceRequired: false,
        },
        scope,
      );

      const school = form.schoolId
        ? await scope.schoolRepository.get(form.schoolId)
        : null;
      await scope.participantRepository.ensure(account.id);
      const code = await scope.participantRepository.ensureCode(account.id);
      const created = await scope.registrationRepository.create({
        participationRole: form.participationRole,
        grade: form.grade ?? null,
        schoolId: form.schoolId ?? null,
        region: form.region ?? school?.region ?? null,
        settlement: form.settlement ?? school?.settlement ?? null,
        diet: form.diet ?? null,
        tshirtSize: form.tshirtSize ?? null,
        tshirtGender: form.tshirtGender ?? profile.gender,
        guardianType: form.guardianType ?? null,
        parentName: form.parentName ?? null,
        parentPhoneNumber: form.parentPhoneNumber ?? null,
        guardianName: form.guardianName ?? null,
        guardianPhoneNumber: form.guardianPhoneNumber ?? null,
        guardianSubject: form.guardianSubject ?? null,
        transportationType: form.participationRole === "driver" ? "personal" : (form.transportationType ?? null),
        transportationOptions: form.participationRole === "driver" ? null : (form.transportationOptions ?? null),
        accommodationType: form.accommodationType ?? null,
        payment: form.payment ?? null,
        logtoSubject: account.id,
        eventId,
        code,
        mainParticipation: {
          categoryId: form.categoryId ?? null,
          subcategoryId,
          categoryLabelId: form.categoryLabelId ?? null,
        },
      });
      if (body.note) {
        await scope.participantLogisticsRepository.upsertState({
          eventId,
          registrationId: created.id,
          note: body.note,
        });
      }
      if (body.markArrived) {
        await setArrivalStatusFn(
          {
            eventId,
            registrationId: created.id,
            status: "arrived",
            actor,
            at: now,
          },
          scope,
        );
      }
      if (payment && Object.keys(payment).length > 0) {
        await setParticipantPaymentFn(
          {
            eventId,
            registrationId: created.id,
            input: payment,
            actor,
            scopes,
          },
          scope,
        );
      }
      return created;
    },
    { isolationLevel: "serializable" },
  );

  return { registration, accountCreated };
}

/** An existing, complete account wins over what was typed; gaps are filled from the form. */
function effectiveProfile(
  account: ParticipantProfile | null,
  typed: DeskParticipantBody["profile"],
): DeskParticipantBody["profile"] {
  const existing = completeProfileSchema.safeParse(account);
  return existing.success ? existing.data : typed;
}

function assertRoleRules(
  form: DeskParticipantBody["form"],
  birthdate: string,
  now: Date,
): void {
  if (form.participationRole !== "student") {
    if (!isAtLeastAge(birthdate, 18, now)) {
      throw new StaffParticipantRuleError(
        "За тази роля участникът трябва да е навършил 18 години",
      );
    }
    return;
  }
  if (isAtLeastAge(birthdate, 20, now)) {
    throw new StaffParticipantRuleError(
      "Като ученици могат да се регистрират само участници под 20 години",
    );
  }
  if (!form.categoryId) {
    throw new StaffParticipantRuleError("Категорията е задължителна за ученици");
  }
  if (form.grade == null) {
    throw new StaffParticipantRuleError("Класът е задължителен за ученици");
  }
  if (!isAtLeastAge(birthdate, 18, now) && form.guardianType === "standalone") {
    throw new StaffParticipantRuleError(
      "Ученици под 18 години не могат да пътуват самостоятелно",
    );
  }
}

/** The student's grade bracket inside the category, or null for the other roles. */
async function resolveCategory(
  eventId: string,
  form: DeskParticipantBody["form"],
  repositories: Pick<
    Dependencies,
    "categoryRepository" | "categoryLabelRepository" | "subcategoryRepository"
  >,
): Promise<string | null> {
  if (!form.categoryId) {
    await assertMainLabelIdAllowedFn(
      { categoryId: null, categoryLabelId: form.categoryLabelId },
      repositories,
    );
    return null;
  }
  const category = await repositories.categoryRepository.get(form.categoryId);
  if (!category || category.eventId !== eventId) {
    throw new StaffParticipantRuleError("Категорията не принадлежи на състезанието");
  }
  assertMainCategoryAllowed(category);
  await assertMainLabelIdAllowedFn(
    { categoryId: category.id, categoryLabelId: form.categoryLabelId },
    repositories,
  );
  if (form.participationRole !== "student" || form.grade == null) {
    return form.subcategoryId ?? null;
  }
  const grade = form.grade;
  const brackets = bracketsForGrade(
    await repositories.subcategoryRepository.listByCategory(form.categoryId),
    grade,
  );
  if (brackets.length !== 1) {
    throw new StaffParticipantRuleError(
      "Няма валидна състезателна група за избрания клас в тази категория",
    );
  }
  return brackets[0]!.id;
}

async function assertNotRegistered(
  subject: string,
  eventId: string,
  repositories: { registrationRepository: RegistrationRepository },
): Promise<void> {
  const { registrationRepository } = repositories;
  if (await registrationRepository.findBySubjectAndEvent(subject, eventId)) {
    throw new RegistrationConflictError(
      "Участникът вече е регистриран за това състезание",
    );
  }
  if (
    await registrationRepository.findAdminCancelledBySubjectAndEvent(subject, eventId)
  ) {
    throw new RegistrationConflictError(
      "Регистрацията на участника е отказана от организаторите и не може да се регистрира отново",
    );
  }
}

async function ensureAccount(
  existing: ParticipantProfile | null,
  typed: {
    email: string | undefined;
    phone: string | undefined;
    profile: DeskParticipantBody["profile"];
  },
  directory: ParticipantDirectory,
): Promise<{ account: ParticipantProfile; accountCreated: boolean }> {
  if (existing) {
    if (!completeProfileSchema.safeParse(existing).success) {
      await directory.patchById(existing.id, typed.profile);
    }
    return { account: existing, accountCreated: false };
  }
  if (!typed.email || !typed.phone) {
    throw new InvalidDirectoryInputError(
      "Имейлът и телефонът са задължителни за нов профил",
    );
  }
  const created = await directory.createUser({
    email: typed.email,
    phone: typed.phone,
    profile: typed.profile,
  });
  return { account: created.profile, accountCreated: created.created };
}
