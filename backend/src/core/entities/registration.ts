import { z } from "zod";
import { baseEntitySchema } from "./base";
import { participationSchema } from "./participation";
import { personNameSchema } from "./person-name";

export const registrationStatusSchema = z.enum([
  "confirmed",
  "waitlisted",
  "cancelled_by_participant",
  "cancelled_by_admin",
]);
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>;

const cancellationReasonTextPattern = new RegExp(
  "^[А-Яа-яЁёЍѝ0-9№.,;:!?()'\"„“”«»–—/\\s-]+$",
);

export const cancellationReasonSchema = z
  .string({ error: "Причината за отказване трябва да е текст" })
  .trim()
  .min(3, "Причината за отказване трябва да съдържа поне 3 символа")
  .max(512, "Причината за отказване не може да е по-дълга от 512 символа")
  .regex(
    cancellationReasonTextPattern,
    "Причината за отказване трябва да е на кирилица със стандартна пунктуация",
  )
  .refine(
    (value) => (value.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) >= 2,
    "Причината за отказване трябва да съдържа поне две букви на кирилица",
  );

export const participationRoleSchema = z.enum([
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
  "driver",
]);
export type ParticipationRole = z.infer<typeof participationRoleSchema>;

export const dietSchema = z.enum(["omnivore", "no_pork", "vegetarian"]);
export type Diet = z.infer<typeof dietSchema>;

export const tshirtSizeSchema = z.enum(["xs", "s", "m", "l", "xl", "xxl"]);
export type TshirtSize = z.infer<typeof tshirtSizeSchema>;

export const tshirtGenderSchema = z.enum(["male", "female"]);
export type TshirtGender = z.infer<typeof tshirtGenderSchema>;

export const guardianTypeSchema = z.enum([
  "standalone",
  "teacher",
  "parent",
  "other",
]);
export type GuardianType = z.infer<typeof guardianTypeSchema>;

export const transportationTypeSchema = z.enum([
  "personal",
  "organized_sofia",
  "organized_plovdiv",
]);
export type TransportationType = z.infer<typeof transportationTypeSchema>;

/**
 * A participant's answers to the event's admin-configured transport questions:
 * option-group id → the chosen choice (verbatim). Defined here (not next to
 * the option-group entity) so the entity modules import one way only; the
 * groups themselves live in `accommodation/transport-option.ts`.
 */
export const transportationOptionsSchema = z.record(
  z.uuid(),
  z.string().trim().min(1),
);
export type TransportationOptions = z.infer<typeof transportationOptionsSchema>;

export const accommodationTypeSchema = z.enum(["personal", "organized"]);
export type AccommodationType = z.infer<typeof accommodationTypeSchema>;

export const benefactorTypeSchema = z.enum([
  "school",
  "organization",
  "personal",
  "none",
]);
export type BenefactorType = z.infer<typeof benefactorTypeSchema>;

export const payerTypeSchema = z.enum(["self", "school", "company", "grant"]);
export type PayerType = z.infer<typeof payerTypeSchema>;

export const transactionTypeSchema = z.enum(["bank-transfer", "cash"]);
export type TransactionType = z.infer<typeof transactionTypeSchema>;

export const bulgarianPhoneNumberSchema = z.string().regex(/^(?:08\d{8}|098\d{7})$/);

const companyEikPattern = /^(?:\d{9}|\d{13})$/;
const vatNumberPattern = /^(?:BG)?\d{9,10}$/i;
const cyrillicLetterPattern = /[А-Яа-яЁёЍѝ]/;
const cyrillicInvoiceTextPattern = /^[А-Яа-яЁёЍѝ0-9№.,;:()'’"\-–/\\\s]+$/;
const cyrillicPersonNamePattern =
  /^[А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*(?: [А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*)*$/;

function hasAtLeastTwoCyrillicLettersPerNamePart(value: string): boolean {
  return value
    .split(" ")
    .every((word) => (word.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) >= 2);
}

export const invoiceSchema = z.object({
  eik: z
    .string()
    .trim()
    .max(13, "ЕИК не може да надвишава 13 цифри.")
    .refine(
      (value) => value.length === 0 || companyEikPattern.test(value),
      "ЕИК трябва да съдържа точно 9 или 13 цифри.",
    )
    .nullish(),
  name: z
    .string()
    .trim()
    .max(128, "Името не може да надвишава 128 символа.")
    .refine(
      (value) =>
        value.length === 0 ||
        (cyrillicLetterPattern.test(value) &&
          cyrillicInvoiceTextPattern.test(value)),
      "Използвайте само кирилица, цифри и стандартни символи.",
    )
    .nullish(),
  address: z
    .string()
    .trim()
    .max(256, "Адресът не може да надвишава 256 символа.")
    .refine(
      (value) =>
        value.length === 0 ||
        (cyrillicLetterPattern.test(value) &&
          cyrillicInvoiceTextPattern.test(value)),
      "Използвайте само кирилица, цифри и стандартни символи.",
    )
    .nullish(),
  vat: z
    .string()
    .trim()
    .max(12, "Номерът по ДДС не може да надвишава 12 символа.")
    .refine(
      (value) => value.length === 0 || vatNumberPattern.test(value),
      "Номерът по ДДС трябва да съдържа 9 или 10 цифри, по избор с префикс BG.",
    )
    .nullish(),
  mol: z
    .string()
    .trim()
    .max(128, "МОЛ не може да надвишава 128 символа.")
    .refine(
      (value) => value.length === 0 || cyrillicPersonNamePattern.test(value),
      "Използвайте само кирилица, единични интервали, тирета или апострофи.",
    )
    .refine(
      (value) =>
        value.length === 0 || hasAtLeastTwoCyrillicLettersPerNamePart(value),
      "Всяка част от името трябва да съдържа поне 2 букви.",
    )
    .nullish(),
});

export type Invoice = z.infer<typeof invoiceSchema>;

export const paymentInfoSchema = z.object({
  payerType: payerTypeSchema.nullish(),
  grantSource: z
    .string()
    .trim()
    .min(2, "Източникът на стипендията трябва да съдържа поне 2 символа.")
    .max(128, "Източникът на стипендията не може да надвишава 128 символа.")
    .regex(
      /^[А-Яа-яЁёЍѝ'’\-\s0-9]+$/,
      "Източникът на стипендията трябва да бъде изписан на кирилица и може да съдържа цифри и тирета.",
    )
    .refine(
      (value) => (value.match(/[А-Яа-яЁёЍѝ]/g) ?? []).length >= 2,
      "Източникът на стипендията трябва да съдържа поне 2 букви на кирилица.",
    )
    .nullish(),
  transactionType: transactionTypeSchema.nullish(),
  invoiceDetails: invoiceSchema.nullish(),
});

export type PaymentInfo = z.infer<typeof paymentInfoSchema>;

export const paymentSchema = z.object({
  all: paymentInfoSchema.nullish(),
  accommodation: paymentInfoSchema.nullish(),
  transport: paymentInfoSchema.nullish(),
});

export type Payment = z.infer<typeof paymentSchema>;

/**
 * The registration as it goes over the wire: flat, with the main
 * participation's fields (`categoryId`, `subcategoryId`, `participantGroupId`,
 * `turnedInAt`, `certificateWritten`) alongside the registration's own. The
 * entity ({@link registrationSchema}) holds those under `participations`;
 * {@link toRegistrationResponse} is the one place that flattens them.
 */
const registrationWireDataSchema = z.object({
  /**
   * The participant's global 5-digit id — the SAME across every event they
   * enter, and unique across participants (see `participants.code`).
   */
  code: z.string(),
  /** Foreign reference to the Logto subject (the participant). */
  logtoSubject: z.string().min(1),
  eventId: z.uuid(),
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullable(),
  subcategoryId: z.uuid().nullable(),
  /** The category's label chosen at registration; null when the category has none. */
  categoryLabelId: z.uuid().nullable(),
  grade: z.number().int().nullable(),
  schoolId: z.uuid().nullable(),
  /** Team/group membership, set by group management — not by self-registration. */
  participantGroupId: z.uuid().nullable(),
  region: z.string().nullable(),
  settlement: z.string().nullable(),
  diet: dietSchema.nullable(),
  tshirtSize: tshirtSizeSchema.nullable(),
  tshirtGender: tshirtGenderSchema.nullable(),
  guardianType: guardianTypeSchema.nullable(),
  parentName: z.string().nullable(),
  parentPhoneNumber: z
    .string()
    .regex(/^\+?[\d\s\-()]+$/)
    .nullable(),
  guardianName: z.string().nullable(),
  guardianPhoneNumber: z
    .string()
    .regex(/^\+?[\d\s\-()]+$/)
    .nullable(),
  guardianSubject: z.string().nullable(),
  transportationType: transportationTypeSchema.nullable(),
  /**
   * Answers to the event's admin-configured transport questions (option-group
   * id → chosen choice). Only meaningful for an `organized_*` route.
   */
  transportationOptions: transportationOptionsSchema.nullable(),
  accommodationType: accommodationTypeSchema.nullable(),
  payment: paymentSchema.nullable(),
  certificateWritten: z.boolean(),
  /** When staff confirmed that the participant submitted their work. */
  turnedInAt: z.date().nullable(),
  status: registrationStatusSchema,
  cancellationReason: z.string().nullable(),
  cancelledAt: z.date().nullable(),
  cancelledBySubject: z.string().nullable(),
});

const mainParticipationFields = {
  categoryId: true,
  subcategoryId: true,
  categoryLabelId: true,
  participantGroupId: true,
  certificateWritten: true,
  turnedInAt: true,
} as const;

/** The registration's own data: everything except what moved to its participations. */
export const registrationDataSchema =
  registrationWireDataSchema.omit(mainParticipationFields);
export type RegistrationData = z.infer<typeof registrationDataSchema>;

/**
 * A registration with its participations, the main one first (index 0; use
 * `mainParticipation`). Every registration read returns them loaded.
 */
export const registrationSchema = baseEntitySchema
  .merge(registrationDataSchema)
  .extend({ participations: z.array(participationSchema) });
export type Registration = z.infer<typeof registrationSchema>;

/** The registration on the wire (flat; see {@link registrationWireDataSchema}). */
export const registrationResponseSchema = baseEntitySchema.merge(
  registrationWireDataSchema,
);
export type RegistrationResponse = z.infer<typeof registrationResponseSchema>;

/**
 * The single mapping from the entity to the wire shape: drops `participations`
 * and puts the main participation's fields back on the registration.
 */
export function toRegistrationResponse(
  registration: Registration,
): RegistrationResponse {
  const { participations, ...rest } = registration;
  const main = participations[0];
  if (!main?.isMain) {
    throw new Error("Registration has no main participation loaded");
  }
  return {
    ...rest,
    categoryId: main.categoryId,
    subcategoryId: main.subcategoryId,
    categoryLabelId: main.categoryLabelId,
    participantGroupId: main.participantGroupId,
    turnedInAt: main.turnedInAt,
    certificateWritten: main.certificateWritten,
  };
}

/**
 * A registration as its owner sees it, on the wire: plus whether they have
 * arrived, derived from the arrival the Registry recorded
 * (`participant_logistics.arrivedAt`).
 */
export const participantRegistrationResponseSchema =
  registrationResponseSchema.extend({
    attended: z.boolean(),
    /**
     * The additional categories staff added to the person, in the order added
     * (read-only for them; the main category is `categoryId`).
     */
    additionalCategories: z.array(
      z.object({ id: z.uuid(), name: z.string() }),
    ),
  });
export type ParticipantRegistration = z.infer<
  typeof participantRegistrationResponseSchema
>;

// Enrollment fields the caller supplies (no identity/status/attendance/work submission).
export const registrationFormBaseSchema = z.object({
  participationRole: participationRoleSchema,
  categoryId: z.uuid().nullish(),
  subcategoryId: z.uuid().nullish(),
  /** Required when the chosen category has labels, empty otherwise. */
  categoryLabelId: z.uuid().nullish(),
  grade: z.number().int().nullish(),
  schoolId: z.uuid().nullish(),
  region: z.string().nullish(),
  settlement: z.string().nullish(),
  diet: dietSchema.nullish(),
  tshirtSize: tshirtSizeSchema.nullish(),
  tshirtGender: tshirtGenderSchema.nullish(),
  guardianType: guardianTypeSchema.nullish(),
  parentName: personNameSchema.nullish(),
  parentPhoneNumber: bulgarianPhoneNumberSchema.nullish(),
  guardianName: personNameSchema.nullish(),
  guardianPhoneNumber: bulgarianPhoneNumberSchema.nullish(),
  guardianSubject: z.string().nullish(),
  transportationType: transportationTypeSchema.nullish(),
  transportationOptions: transportationOptionsSchema.nullish(),
  accommodationType: accommodationTypeSchema.nullish(),
  payment: paymentSchema.nullish(),
});

const requiredRegistrationTextSchema = z
  .string()
  .trim()
  .min(1, "Полето е задължително");

export const teacherSubjectSchema = z
  .string({ error: "Предметът трябва да е текст" })
  .trim()
  .min(2, "Предметът трябва да съдържа поне 2 символа")
  .max(128, "Предметът не може да е по-дълъг от 128 символа")
  .regex(/^[А-Яа-яЁёЍѝ'’\-\s]+$/, "Предметът трябва да е написан на кирилица");

// Students compete, so they must pick a category + grade subcategory
// (predefined). Accompanying roles (teacher/parent/…) don't need them.
function requireCategoryForStudents(
  value: {
    participationRole: ParticipationRole;
    categoryId?: unknown;
    subcategoryId?: unknown;
    grade?: unknown;
    schoolId?: unknown;
    guardianType?: GuardianType | null;
    parentName?: unknown;
    parentPhoneNumber?: unknown;
    guardianName?: unknown;
    guardianPhoneNumber?: unknown;
  },
  ctx: z.RefinementCtx,
): void {
  if (value.participationRole !== "student") return;
  if (!value.categoryId) {
    ctx.addIssue({
      code: "custom",
      path: ["categoryId"],
      message: "Категорията е задължителна за ученици",
    });
  }
  if (!value.subcategoryId) {
    ctx.addIssue({
      code: "custom",
      path: ["subcategoryId"],
      message: "Групата по клас е задължителна за ученици",
    });
  }
  if (value.grade == null) {
    ctx.addIssue({
      code: "custom",
      path: ["grade"],
      message: "Класът е задължителен за ученици",
    });
  }
  if (!value.guardianType) {
    ctx.addIssue({
      code: "custom",
      path: ["guardianType"],
      message: "Изберете с кого пътува ученикът",
    });
  }
  if (!value.parentName) {
    ctx.addIssue({
      code: "custom",
      path: ["parentName"],
      message: "Името на родител е задължително за ученици",
    });
  }
  if (!value.parentPhoneNumber) {
    ctx.addIssue({
      code: "custom",
      path: ["parentPhoneNumber"],
      message: "Телефонът на родител е задължителен за ученици",
    });
  }

  if (value.guardianType === "teacher" || value.guardianType === "other") {
    if (!value.guardianName) {
      ctx.addIssue({
        code: "custom",
        path: ["guardianName"],
        message: "Името на придружителя е задължително",
      });
    }
    if (!value.guardianPhoneNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["guardianPhoneNumber"],
        message: "Телефонът на придружителя е задължителен",
      });
    }
  }
}

// Every role picks a school: students and staff their own, accompanying roles
// (parent, chaperone, driver) the school they travel with.
function requireSchool(
  value: { schoolId?: unknown },
  ctx: z.RefinementCtx,
): void {
  if (!value.schoolId) {
    ctx.addIssue({
      code: "custom",
      path: ["schoolId"],
      message: "Училището е задължително",
    });
  }
}

function requireAccommodationDetails(
  value: { accommodationType: AccommodationType; diet?: Diet | null },
  ctx: z.RefinementCtx,
): void {
  if (value.accommodationType === "organized" && !value.diet) {
    ctx.addIssue({
      code: "custom",
      path: ["diet"],
      message: "Изберете хранене при организирано настаняване",
    });
  }
}

function requirePaymentForSelectedServices(
  value: {
    participationRole: ParticipationRole;
    accommodationType: AccommodationType;
    transportationType: TransportationType;
    payment?: Payment | null;
  },
  ctx: z.RefinementCtx,
): void {
  const needsAccommodation = value.accommodationType === "organized";
  const needsTransport = value.transportationType !== "personal";
  if (!needsAccommodation && !needsTransport) return;

  const payment = value.payment;
  if (!payment) {
    ctx.addIssue({
      code: "custom",
      path: ["payment"],
      message: "Данните за плащане са задължителни при организирани услуги",
    });
    return;
  }

  if (needsAccommodation && needsTransport) {
    const hasUnified = payment.all != null;
    const hasSeparate =
      payment.accommodation != null && payment.transport != null;
    if (!hasUnified && !hasSeparate) {
      ctx.addIssue({
        code: "custom",
        path: ["payment"],
        message:
          "Посочете общо плащане или отделни плащания за настаняване и транспорт",
      });
    }
    return;
  }

  const requiredService = needsAccommodation ? "accommodation" : "transport";
  if (payment[requiredService] == null) {
    ctx.addIssue({
      code: "custom",
      path: ["payment", requiredService],
      message: `Данните за плащане на ${requiredService === "accommodation" ? "настаняването" : "транспорта"} са задължителни`,
    });
  }
}

function requireGrantSources(
  value: { payment?: Payment | null },
  ctx: z.RefinementCtx,
): void {
  if (!value.payment) return;

  for (const name of ["all", "accommodation", "transport"] as const) {
    const paymentInfo = value.payment[name];
    if (paymentInfo?.payerType !== "grant" || paymentInfo.grantSource?.trim())
      continue;

    ctx.addIssue({
      code: "custom",
      path: ["payment", name, "grantSource"],
      message: "Въведете откъде е взета стипендията.",
    });
  }
}

function requirePaymentDetails(
  value: { participationRole: ParticipationRole; payment?: Payment | null },
  ctx: z.RefinementCtx,
): void {
  if (!value.payment) return;

  for (const name of ["all", "accommodation", "transport"] as const) {
    const paymentInfo = value.payment[name];
    if (paymentInfo == null) continue;

    if (!paymentInfo.payerType) {
      ctx.addIssue({
        code: "custom",
        path: ["payment", name, "payerType"],
        message: "Изберете кой ще заплати.",
      });
      continue;
    }

    const schoolPaysForStudent =
      paymentInfo.payerType === "school" &&
      value.participationRole === "student";
    if (
      paymentInfo.payerType !== "grant" &&
      !schoolPaysForStudent &&
      !paymentInfo.transactionType
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["payment", name, "transactionType"],
        message: "Изберете метод на плащане.",
      });
    }

    if (
      paymentInfo.payerType !== "company" &&
      !schoolPaysForStudent &&
      paymentInfo.payerType !== "school"
    )
      continue;
    if (schoolPaysForStudent) continue;

    const invoice = paymentInfo.invoiceDetails;
    const requiredFields: Array<[keyof Invoice, string, number]> = [
      ["eik", "Въведете ЕИК.", 1],
      ["name", "Въведете име на фирма/училище.", 2],
      ["address", "Въведете адрес на фирма/училище.", 3],
      ["mol", "Въведете МОЛ.", 2],
    ];

    for (const [field, requiredMessage, minimumLength] of requiredFields) {
      const fieldValue = invoice?.[field];
      if (
        typeof fieldValue === "string" &&
        fieldValue.trim().length >= minimumLength
      )
        continue;

      ctx.addIssue({
        code: "custom",
        path: ["payment", name, "invoiceDetails", field],
        message: fieldValue?.trim()
          ? `Полето трябва да съдържа поне ${minimumLength} символа.`
          : requiredMessage,
      });
    }
  }
}

/**
 * Self-registration body: subject from the token, event from the path.
 * Payment information is checked according to the selected payer so clients
 * cannot bypass the invoice fields required for a company or a school.
 */
export const registrationFormSchema = registrationFormBaseSchema
  .extend({
    region: requiredRegistrationTextSchema,
    settlement: requiredRegistrationTextSchema,
    tshirtSize: tshirtSizeSchema,
    tshirtGender: tshirtGenderSchema,
    transportationType: transportationTypeSchema,
    accommodationType: accommodationTypeSchema,
  })
  .superRefine(requireCategoryForStudents)
  .superRefine(requireSchool)
  .superRefine(requireAccommodationDetails)
  .superRefine(requirePaymentForSelectedServices)
  .superRefine(requireGrantSources)
  .superRefine(requirePaymentDetails);

export type RegistrationForm = z.infer<typeof registrationFormSchema>;

/** Participant editing their own enrollment (no status/attendance). */
export const updateMyRegistrationSchema = registrationFormBaseSchema
  .partial()
  .superRefine(requireGrantSources);
export type UpdateMyRegistration = z.infer<typeof updateMyRegistrationSchema>;

/** Staff editing a registration: enrollment fields (status, arrival and the certificate flags have their own writes). */
export const updateRegistrationSchema = registrationFormBaseSchema
  .partial()
  .extend({
    /**
     * Additional participations to remove along with a change of the main
     * category (the ones that category's change would leave without a category
     * they require). Never the main one; none that is turned in.
     */
    removeParticipationIds: z.array(z.uuid()).optional(),
  })
  .superRefine(requireGrantSources);
export type UpdateRegistration = z.infer<typeof updateRegistrationSchema>;

/**
 * Confirm or waitlist a registration (`PATCH /registrations/:id/status`).
 * Cancellation goes through its dedicated action so actor/reason/time are
 * always captured and cancelled rows cannot be reactivated by editing.
 */
export const setRegistrationStatusSchema = z.object({
  status: z.enum(["confirmed", "waitlisted"]),
});
export type SetRegistrationStatus = z.infer<typeof setRegistrationStatusSchema>;

/** Dedicated work-submission toggle; guarded by the `scoring:turn-in` desk. */
export const setTurnedInSchema = z.object({
  turnedIn: z.boolean(),
  /**
   * The category whose participation is turned in or cleared (a group within
   * it). Absent: the main participation.
   */
  categoryId: z.uuid().optional(),
});
export type SetTurnedIn = z.infer<typeof setTurnedInSchema>;

/**
 * Body of `POST /events/:eventId/categories/:categoryId/turn-in`: turn in
 * everyone who came. The names are there for the history, which keeps the
 * body; `count` is what the confirmation showed.
 */
export const turnInCategorySchema = z.object({
  /** One age group; null: the whole category. */
  subcategoryId: z.uuid().nullable(),
  categoryName: z.string().trim().min(1).max(200),
  /** The age group's name; null with the whole category. */
  subcategoryName: z.string().trim().min(1).max(200).nullable(),
  count: z.number().int().min(1),
});
export type TurnInCategory = z.infer<typeof turnInCategorySchema>;

/** Response of `POST /events/:eventId/categories/:categoryId/turn-in`. */
export const turnInCategoryResultSchema = z.object({
  /** How many people were turned in. */
  turnedIn: z.number().int(),
});

/** Dedicated certificate write; guarded by `scoring:certificates`. */
export const setCertificateSchema = z.object({
  certificateWritten: z.boolean(),
  /**
   * The category whose participation's certificate is marked. Absent: the main
   * participation (a non-student's certificate for taking part).
   */
  categoryId: z.uuid().optional(),
});
export type SetCertificate = z.infer<typeof setCertificateSchema>;

export const cancelMyRegistrationSchema = z.object({
  reason: cancellationReasonSchema,
});
export type CancelMyRegistration = z.infer<typeof cancelMyRegistrationSchema>;

export const adminCancelRegistrationSchema = z.object({
  reason: cancellationReasonSchema.optional(),
});
export type AdminCancelRegistration = z.infer<
  typeof adminCancelRegistrationSchema
>;

/**
 * What creates a registration: its own fields plus the data of its main
 * participation, which the repository creates in the same transaction.
 */
export const createRegistrationInputSchema = registrationFormBaseSchema
  .omit({ categoryId: true, subcategoryId: true, categoryLabelId: true })
  .extend({
    logtoSubject: z.string().min(1),
    eventId: z.uuid(),
    // The participant's global id, resolved by the use case before insert.
    code: z.string(),
    mainParticipation: z.object({
      categoryId: z.uuid().nullish(),
      subcategoryId: z.uuid().nullish(),
      categoryLabelId: z.uuid().nullish(),
      participantGroupId: z.uuid().nullish(),
    }),
  });
export type CreateRegistrationInput = z.infer<
  typeof createRegistrationInputSchema
>;

/**
 * Splits an edit body into what belongs to the registration and what belongs
 * to its main participation (`categoryId`, `subcategoryId`, `categoryLabelId`), keeping the
 * input schemas flat. Absent keys stay absent; `undefined` ones are dropped.
 */
export function splitMainParticipationFields<
  T extends {
    categoryId?: string | null;
    subcategoryId?: string | null;
    categoryLabelId?: string | null;
  },
>(input: T) {
  const { categoryId, subcategoryId, categoryLabelId, ...registration } = input;
  const participation: {
    categoryId?: string | null;
    subcategoryId?: string | null;
    categoryLabelId?: string | null;
  } = {};
  if (categoryId !== undefined) participation.categoryId = categoryId;
  if (subcategoryId !== undefined) participation.subcategoryId = subcategoryId;
  if (categoryLabelId !== undefined) participation.categoryLabelId = categoryLabelId;
  return { registration, participation };
}
