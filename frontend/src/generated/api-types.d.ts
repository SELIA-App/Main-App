// AUTO-GENERATED — do not edit by hand.
// Source: backend `bun run gen:api-types` (tsc --emitDeclarationOnly + rollup-plugin-dts).
// Regenerate whenever backend routes/schemas change; CI enforces freshness.

import * as hono_hono_base from 'hono/hono-base';
import * as hono_utils_types from 'hono/utils/types';
import { z } from 'zod';
import * as hono_utils_http_status from 'hono/utils/http-status';
import * as hono_types from 'hono/types';

declare const eventTypeSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
}, z.core.$strip>;
type EventType = z.infer<typeof eventTypeSchema>;
declare const createEventTypeInputSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
type CreateEventTypeInput = z.infer<typeof createEventTypeInputSchema>;

declare const eventSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
    shortName: z.ZodString;
    slug: z.ZodString;
    eventTypeId: z.ZodNullable<z.ZodUUID>;
    status: z.ZodEnum<{
        draft: "draft";
        open: "open";
        closed: "closed";
    }>;
    startsAt: z.ZodNullable<z.ZodDate>;
    endsAt: z.ZodNullable<z.ZodDate>;
    registrationOpensAt: z.ZodNullable<z.ZodDate>;
    registrationClosesAt: z.ZodNullable<z.ZodDate>;
    currentPhaseId: z.ZodNullable<z.ZodUUID>;
}, z.core.$strip>;
type Event = z.infer<typeof eventSchema>;
declare const createEventInputSchema: z.ZodObject<{
    name: z.ZodString;
    shortName: z.ZodString;
    slug: z.ZodString;
    eventTypeId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    status: z.ZodOptional<z.ZodEnum<{
        draft: "draft";
        open: "open";
        closed: "closed";
    }>>;
    startsAt: z.ZodCoercedDate<unknown>;
    endsAt: z.ZodCoercedDate<unknown>;
    registrationOpensAt: z.ZodOptional<z.ZodNullable<z.ZodCoercedDate<unknown>>>;
    registrationClosesAt: z.ZodOptional<z.ZodNullable<z.ZodCoercedDate<unknown>>>;
}, z.core.$strip>;
type CreateEventInput = z.infer<typeof createEventInputSchema>;

declare const categoryDataSchema: z.ZodObject<{
    eventTypeId: z.ZodNullable<z.ZodUUID>;
    eventId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    slug: z.ZodString;
    isGroup: z.ZodDefault<z.ZodBoolean>;
    maxGroupSize: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
    groupFormingDeadline: z.ZodDefault<z.ZodNullable<z.ZodDate>>;
    additionalOnly: z.ZodDefault<z.ZodBoolean>;
    hiddenFromPublic: z.ZodDefault<z.ZodBoolean>;
    allowedRoles: z.ZodDefault<z.ZodNullable<z.ZodArray<z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
        driver: "driver";
    }>>>>;
    requiresCategoryId: z.ZodDefault<z.ZodNullable<z.ZodUUID>>;
}, z.core.$strip>;
type CategoryData = z.infer<typeof categoryDataSchema>;
declare const categorySchema: z.ZodObject<{
    eventTypeId: z.ZodNullable<z.ZodUUID>;
    eventId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    slug: z.ZodString;
    isGroup: z.ZodDefault<z.ZodBoolean>;
    maxGroupSize: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
    groupFormingDeadline: z.ZodDefault<z.ZodNullable<z.ZodDate>>;
    additionalOnly: z.ZodDefault<z.ZodBoolean>;
    hiddenFromPublic: z.ZodDefault<z.ZodBoolean>;
    allowedRoles: z.ZodDefault<z.ZodNullable<z.ZodArray<z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
        driver: "driver";
    }>>>>;
    requiresCategoryId: z.ZodDefault<z.ZodNullable<z.ZodUUID>>;
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
}, z.core.$strip>;
type Category = z.infer<typeof categorySchema>;
declare const createCategoryInputSchema: z.ZodObject<{
    eventTypeId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    eventId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    name: z.ZodString;
    slug: z.ZodString;
}, z.core.$strip>;
type CreateCategoryInput = z.infer<typeof createCategoryInputSchema> & Partial<Pick<CategoryData, "isGroup" | "maxGroupSize" | "groupFormingDeadline" | "additionalOnly" | "hiddenFromPublic" | "allowedRoles" | "requiresCategoryId">>;

declare const subcategorySchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    categoryId: z.ZodUUID;
    name: z.ZodString;
    minGrade: z.ZodNullable<z.ZodNumber>;
    maxGrade: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
type Subcategory = z.infer<typeof subcategorySchema>;
declare const createSubcategoryInputSchema: z.ZodObject<{
    categoryId: z.ZodUUID;
    name: z.ZodString;
    minGrade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    maxGrade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
type CreateSubcategoryInput = z.infer<typeof createSubcategoryInputSchema>;

/**
 * A category's label („Етикет“): one of the choices a participant makes at
 * registration when the category has labels (game-dev: design or concept). It
 * only helps the jury form groups; it has no effect on ranking and is never
 * shown there.
 */
declare const categoryLabelDataSchema: z.ZodObject<{
    categoryId: z.ZodUUID;
    name: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
type CategoryLabelData = z.infer<typeof categoryLabelDataSchema>;
declare const categoryLabelSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    categoryId: z.ZodUUID;
    name: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
type CategoryLabel = z.infer<typeof categoryLabelSchema>;
type CreateCategoryLabelInput = CategoryLabelData;

declare const schoolOperationStatusSchema: z.ZodEnum<{
    active: "active";
    temporarily_inactive: "temporarily_inactive";
    inactive: "inactive";
}>;
type SchoolOperationStatus = z.infer<typeof schoolOperationStatusSchema>;
declare const schoolSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    instid: z.ZodNullable<z.ZodNumber>;
    eik: z.ZodNullable<z.ZodString>;
    fullName: z.ZodString;
    shortName: z.ZodNullable<z.ZodString>;
    region: z.ZodString;
    settlement: z.ZodString;
    ownership: z.ZodEnum<{
        municipal: "municipal";
        state: "state";
        private: "private";
        spiritual: "spiritual";
        international_contract: "international_contract";
    }>;
    operationStatus: z.ZodEnum<{
        active: "active";
        temporarily_inactive: "temporarily_inactive";
        inactive: "inactive";
    }>;
    type: z.ZodString;
    registeredAddress: z.ZodNullable<z.ZodString>;
    activityAddress: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type School = z.infer<typeof schoolSchema>;
declare const createSchoolInputSchema: z.ZodObject<{
    instid: z.ZodNumber;
    eik: z.ZodOptional<z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>>;
    fullName: z.ZodString;
    shortName: z.ZodOptional<z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>>;
    region: z.ZodString;
    settlement: z.ZodString;
    ownership: z.ZodEnum<{
        municipal: "municipal";
        state: "state";
        private: "private";
        spiritual: "spiritual";
        international_contract: "international_contract";
    }>;
    operationStatus: z.ZodOptional<z.ZodEnum<{
        active: "active";
        temporarily_inactive: "temporarily_inactive";
        inactive: "inactive";
    }>>;
    type: z.ZodString;
    registeredAddress: z.ZodOptional<z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>>;
    activityAddress: z.ZodOptional<z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>>;
}, z.core.$strip>;
type CreateSchoolInput = z.infer<typeof createSchoolInputSchema>;

/**
 * One registration's taking part in one category. A registration always has
 * exactly one main participation (`isMain`), possibly without a category (a
 * non-student, or a substitute before completion). What belongs to the
 * participant's work — category, grade bracket, scoring group, turn-in and the
 * certificate flag — lives here, not on the registration.
 */
declare const participationSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    registrationId: z.ZodUUID;
    isMain: z.ZodBoolean;
    categoryId: z.ZodNullable<z.ZodUUID>;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    participantGroupId: z.ZodNullable<z.ZodUUID>;
    categoryLabelId: z.ZodNullable<z.ZodUUID>;
    turnedInAt: z.ZodNullable<z.ZodDate>;
    turnedInBySubject: z.ZodNullable<z.ZodString>;
    certificateWritten: z.ZodBoolean;
}, z.core.$strip>;
type Participation = z.infer<typeof participationSchema>;
/** The fields of a participation a use case may set (everything else is stamped by the repository). */
type ParticipationFields = Partial<Pick<Participation, "categoryId" | "subcategoryId" | "participantGroupId" | "categoryLabelId" | "turnedInAt" | "turnedInBySubject" | "certificateWritten">>;

declare const participationRoleSchema: z.ZodEnum<{
    student: "student";
    teacher: "teacher";
    director: "director";
    parent: "parent";
    chaperone: "chaperone";
    driver: "driver";
}>;
type ParticipationRole = z.infer<typeof participationRoleSchema>;
/** The registration's own data: everything except what moved to its participations. */
declare const registrationDataSchema: z.ZodObject<{
    status: z.ZodEnum<{
        confirmed: "confirmed";
        waitlisted: "waitlisted";
        cancelled_by_participant: "cancelled_by_participant";
        cancelled_by_admin: "cancelled_by_admin";
    }>;
    participationRole: z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
        driver: "driver";
    }>;
    code: z.ZodString;
    logtoSubject: z.ZodString;
    eventId: z.ZodUUID;
    grade: z.ZodNullable<z.ZodNumber>;
    schoolId: z.ZodNullable<z.ZodUUID>;
    region: z.ZodNullable<z.ZodString>;
    settlement: z.ZodNullable<z.ZodString>;
    diet: z.ZodNullable<z.ZodEnum<{
        omnivore: "omnivore";
        no_pork: "no_pork";
        vegetarian: "vegetarian";
    }>>;
    tshirtSize: z.ZodNullable<z.ZodEnum<{
        xs: "xs";
        s: "s";
        m: "m";
        l: "l";
        xl: "xl";
        xxl: "xxl";
    }>>;
    tshirtGender: z.ZodNullable<z.ZodEnum<{
        male: "male";
        female: "female";
    }>>;
    guardianType: z.ZodNullable<z.ZodEnum<{
        teacher: "teacher";
        parent: "parent";
        standalone: "standalone";
        other: "other";
    }>>;
    parentName: z.ZodNullable<z.ZodString>;
    parentPhoneNumber: z.ZodNullable<z.ZodString>;
    guardianName: z.ZodNullable<z.ZodString>;
    guardianPhoneNumber: z.ZodNullable<z.ZodString>;
    guardianSubject: z.ZodNullable<z.ZodString>;
    transportationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>>;
    transportationOptions: z.ZodNullable<z.ZodRecord<z.ZodUUID, z.ZodString>>;
    accommodationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized: "organized";
    }>>;
    payment: z.ZodNullable<z.ZodObject<{
        all: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        accommodation: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        transport: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
    }, z.core.$strip>>;
    cancellationReason: z.ZodNullable<z.ZodString>;
    cancelledAt: z.ZodNullable<z.ZodDate>;
    cancelledBySubject: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type RegistrationData = z.infer<typeof registrationDataSchema>;
/**
 * A registration with its participations, the main one first (index 0; use
 * `mainParticipation`). Every registration read returns them loaded.
 */
declare const registrationSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    status: z.ZodEnum<{
        confirmed: "confirmed";
        waitlisted: "waitlisted";
        cancelled_by_participant: "cancelled_by_participant";
        cancelled_by_admin: "cancelled_by_admin";
    }>;
    participationRole: z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
        driver: "driver";
    }>;
    code: z.ZodString;
    logtoSubject: z.ZodString;
    eventId: z.ZodUUID;
    grade: z.ZodNullable<z.ZodNumber>;
    schoolId: z.ZodNullable<z.ZodUUID>;
    region: z.ZodNullable<z.ZodString>;
    settlement: z.ZodNullable<z.ZodString>;
    diet: z.ZodNullable<z.ZodEnum<{
        omnivore: "omnivore";
        no_pork: "no_pork";
        vegetarian: "vegetarian";
    }>>;
    tshirtSize: z.ZodNullable<z.ZodEnum<{
        xs: "xs";
        s: "s";
        m: "m";
        l: "l";
        xl: "xl";
        xxl: "xxl";
    }>>;
    tshirtGender: z.ZodNullable<z.ZodEnum<{
        male: "male";
        female: "female";
    }>>;
    guardianType: z.ZodNullable<z.ZodEnum<{
        teacher: "teacher";
        parent: "parent";
        standalone: "standalone";
        other: "other";
    }>>;
    parentName: z.ZodNullable<z.ZodString>;
    parentPhoneNumber: z.ZodNullable<z.ZodString>;
    guardianName: z.ZodNullable<z.ZodString>;
    guardianPhoneNumber: z.ZodNullable<z.ZodString>;
    guardianSubject: z.ZodNullable<z.ZodString>;
    transportationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>>;
    transportationOptions: z.ZodNullable<z.ZodRecord<z.ZodUUID, z.ZodString>>;
    accommodationType: z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized: "organized";
    }>>;
    payment: z.ZodNullable<z.ZodObject<{
        all: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        accommodation: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        transport: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
    }, z.core.$strip>>;
    cancellationReason: z.ZodNullable<z.ZodString>;
    cancelledAt: z.ZodNullable<z.ZodDate>;
    cancelledBySubject: z.ZodNullable<z.ZodString>;
    participations: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        createdAt: z.ZodDate;
        updatedAt: z.ZodDate;
        registrationId: z.ZodUUID;
        isMain: z.ZodBoolean;
        categoryId: z.ZodNullable<z.ZodUUID>;
        subcategoryId: z.ZodNullable<z.ZodUUID>;
        participantGroupId: z.ZodNullable<z.ZodUUID>;
        categoryLabelId: z.ZodNullable<z.ZodUUID>;
        turnedInAt: z.ZodNullable<z.ZodDate>;
        turnedInBySubject: z.ZodNullable<z.ZodString>;
        certificateWritten: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
type Registration = z.infer<typeof registrationSchema>;
/**
 * What creates a registration: its own fields plus the data of its main
 * participation, which the repository creates in the same transaction.
 */
declare const createRegistrationInputSchema: z.ZodObject<{
    participationRole: z.ZodEnum<{
        student: "student";
        teacher: "teacher";
        director: "director";
        parent: "parent";
        chaperone: "chaperone";
        driver: "driver";
    }>;
    grade: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    schoolId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    region: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    settlement: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    diet: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        omnivore: "omnivore";
        no_pork: "no_pork";
        vegetarian: "vegetarian";
    }>>>;
    tshirtSize: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        xs: "xs";
        s: "s";
        m: "m";
        l: "l";
        xl: "xl";
        xxl: "xxl";
    }>>>;
    tshirtGender: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        male: "male";
        female: "female";
    }>>>;
    guardianType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        teacher: "teacher";
        parent: "parent";
        standalone: "standalone";
        other: "other";
    }>>>;
    parentName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    parentPhoneNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    guardianName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    guardianPhoneNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    guardianSubject: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    transportationType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>>>;
    transportationOptions: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodUUID, z.ZodString>>>;
    accommodationType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        personal: "personal";
        organized: "organized";
    }>>>;
    payment: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        all: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        accommodation: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        transport: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            payerType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                school: "school";
                self: "self";
                company: "company";
                grant: "grant";
            }>>>;
            grantSource: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            transactionType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                "bank-transfer": "bank-transfer";
                cash: "cash";
            }>>>;
            invoiceDetails: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                eik: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                vat: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                mol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
    }, z.core.$strip>>>;
    logtoSubject: z.ZodString;
    eventId: z.ZodUUID;
    code: z.ZodString;
    mainParticipation: z.ZodObject<{
        categoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
        subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
        categoryLabelId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
        participantGroupId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    }, z.core.$strip>;
}, z.core.$strip>;
type CreateRegistrationInput = z.infer<typeof createRegistrationInputSchema>;

declare const scoreSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    registrationId: z.ZodUUID;
    criterionId: z.ZodUUID;
    jurySubject: z.ZodString;
    value: z.ZodNumber;
    isFinished: z.ZodBoolean;
    source: z.ZodEnum<{
        jury: "jury";
        automatic: "automatic";
        moodle: "moodle";
    }>;
}, z.core.$strip>;
type Score = z.infer<typeof scoreSchema>;
declare const createScoreInputSchema: z.ZodObject<{
    registrationId: z.ZodUUID;
    criterionId: z.ZodUUID;
    jurySubject: z.ZodString;
    value: z.ZodNumber;
    isFinished: z.ZodDefault<z.ZodBoolean>;
    source: z.ZodDefault<z.ZodEnum<{
        jury: "jury";
        automatic: "automatic";
        moodle: "moodle";
    }>>;
}, z.core.$strip>;
type CreateScoreInput = z.infer<typeof createScoreInputSchema>;

declare const criterionSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodNullable<z.ZodUUID>;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    phaseId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    maxPoints: z.ZodNumber;
    isAutomatic: z.ZodBoolean;
    position: z.ZodNumber;
}, z.core.$strip>;
type Criterion = z.infer<typeof criterionSchema>;
declare const createCriterionInputSchema: z.ZodObject<{
    eventId: z.ZodNullable<z.ZodUUID>;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    phaseId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    name: z.ZodString;
    maxPoints: z.ZodNumber;
    isAutomatic: z.ZodDefault<z.ZodBoolean>;
    position: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
type CreateCriterionInput = z.infer<typeof createCriterionInputSchema>;

declare const phaseSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    slug: z.ZodString;
    name: z.ZodString;
    order: z.ZodNumber;
    topNOnly: z.ZodBoolean;
}, z.core.$strip>;
type Phase = z.infer<typeof phaseSchema>;
declare const createPhaseInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    slug: z.ZodString;
    name: z.ZodString;
    order: z.ZodDefault<z.ZodNumber>;
    topNOnly: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
type CreatePhaseInput = z.infer<typeof createPhaseInputSchema>;

declare const eventScoringConfigSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    pointStep: z.ZodNumber;
    maxExaminers: z.ZodNumber;
    topN: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
type EventScoringConfig = z.infer<typeof eventScoringConfigSchema>;
declare const createEventScoringConfigInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    pointStep: z.ZodDefault<z.ZodNumber>;
    maxExaminers: z.ZodDefault<z.ZodNumber>;
    topN: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
type CreateEventScoringConfigInput = z.infer<typeof createEventScoringConfigInputSchema>;

declare const juryAssignmentSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodNullable<z.ZodUUID>;
    phaseId: z.ZodNullable<z.ZodUUID>;
    jurySubject: z.ZodString;
}, z.core.$strip>;
type JuryAssignment = z.infer<typeof juryAssignmentSchema>;
declare const createJuryAssignmentInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    subcategoryId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    phaseId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    jurySubject: z.ZodString;
}, z.core.$strip>;
type CreateJuryAssignmentInput = z.infer<typeof createJuryAssignmentInputSchema>;

declare const participantGroupSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    externalId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    source: z.ZodEnum<{
        git_gate: "git_gate";
        excel: "excel";
        manual: "manual";
    }>;
}, z.core.$strip>;
type ParticipantGroup = z.infer<typeof participantGroupSchema>;
declare const createParticipantGroupInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    categoryId: z.ZodUUID;
    externalId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    name: z.ZodString;
    source: z.ZodDefault<z.ZodEnum<{
        git_gate: "git_gate";
        excel: "excel";
        manual: "manual";
    }>>;
}, z.core.$strip>;
type CreateParticipantGroupInput = z.infer<typeof createParticipantGroupInputSchema>;

type ResultStatus = "official" | "pending";

declare const hotelSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
    shortName: z.ZodNullable<z.ZodString>;
    address: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type Hotel = z.infer<typeof hotelSchema>;
declare const createHotelInputSchema: z.ZodObject<{
    name: z.ZodString;
    shortName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    address: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type CreateHotelInput = z.infer<typeof createHotelInputSchema>;
declare const eventHotelSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    hotelId: z.ZodUUID;
    capacity: z.ZodNullable<z.ZodNumber>;
    position: z.ZodNumber;
}, z.core.$strip>;
type EventHotel = z.infer<typeof eventHotelSchema>;
declare const createEventHotelInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    hotelId: z.ZodUUID;
    capacity: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    position: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
type CreateEventHotelInput = z.infer<typeof createEventHotelInputSchema>;
declare const roomSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventHotelId: z.ZodUUID;
    label: z.ZodString;
    capacity: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
type Room = z.infer<typeof roomSchema>;
declare const createRoomInputSchema: z.ZodObject<{
    eventHotelId: z.ZodUUID;
    label: z.ZodString;
    capacity: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
type CreateRoomInput = z.infer<typeof createRoomInputSchema>;
declare const roomAssignmentSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    roomId: z.ZodUUID;
    registrationId: z.ZodUUID;
    assignedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type RoomAssignment = z.infer<typeof roomAssignmentSchema>;
declare const createRoomAssignmentInputSchema: z.ZodObject<{
    roomId: z.ZodUUID;
    registrationId: z.ZodUUID;
    assignedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type CreateRoomAssignmentInput = z.infer<typeof createRoomAssignmentInputSchema>;

declare const travelGroupSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    schoolId: z.ZodNullable<z.ZodUUID>;
    ownerRegistrationId: z.ZodNullable<z.ZodUUID>;
    name: z.ZodString;
    note: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type TravelGroup = z.infer<typeof travelGroupSchema>;
declare const createTravelGroupInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    schoolId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    ownerRegistrationId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
    name: z.ZodString;
}, z.core.$strip>;
type CreateTravelGroupInput = z.infer<typeof createTravelGroupInputSchema>;
declare const travelGroupOverrideSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    registrationId: z.ZodUUID;
    travelGroupId: z.ZodUUID;
    assignedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type TravelGroupOverride = z.infer<typeof travelGroupOverrideSchema>;
declare const createTravelGroupOverrideInputSchema: z.ZodObject<{
    registrationId: z.ZodUUID;
    travelGroupId: z.ZodUUID;
    assignedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type CreateTravelGroupOverrideInput = z.infer<typeof createTravelGroupOverrideInputSchema>;

declare const groupPlacementSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    travelGroupId: z.ZodUUID;
    eventHotelId: z.ZodUUID;
    source: z.ZodEnum<{
        manual: "manual";
        algorithm: "algorithm";
    }>;
    pinned: z.ZodBoolean;
    runId: z.ZodNullable<z.ZodUUID>;
}, z.core.$strip>;
type GroupPlacement = z.infer<typeof groupPlacementSchema>;
declare const createGroupPlacementInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    travelGroupId: z.ZodUUID;
    eventHotelId: z.ZodUUID;
    source: z.ZodDefault<z.ZodEnum<{
        manual: "manual";
        algorithm: "algorithm";
    }>>;
    pinned: z.ZodDefault<z.ZodBoolean>;
    runId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
}, z.core.$strip>;
type CreateGroupPlacementInput = z.infer<typeof createGroupPlacementInputSchema>;
declare const placementRunSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    status: z.ZodEnum<{
        proposed: "proposed";
        committed: "committed";
        discarded: "discarded";
    }>;
    mode: z.ZodEnum<{
        incremental: "incremental";
        reset: "reset";
    }>;
    params: z.ZodNullable<z.ZodObject<{
        mode: z.ZodDefault<z.ZodEnum<{
            incremental: "incremental";
            reset: "reset";
        }>>;
        assignBuses: z.ZodDefault<z.ZodBoolean>;
        respectBusCohesion: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>;
    diff: z.ZodNullable<z.ZodObject<{
        hotelChanges: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            size: z.ZodNumber;
            fromEventHotelId: z.ZodNullable<z.ZodUUID>;
            toEventHotelId: z.ZodUUID;
            clearedRoomAssignments: z.ZodNumber;
        }, z.core.$strip>>;
        hotelRemovals: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            clearedRoomAssignments: z.ZodNumber;
        }, z.core.$strip>>;
        unplaceableGroups: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            size: z.ZodNumber;
            reason: z.ZodString;
        }, z.core.$strip>>;
        hotelOccupancy: z.ZodArray<z.ZodObject<{
            eventHotelId: z.ZodUUID;
            hotelName: z.ZodString;
            capacity: z.ZodNullable<z.ZodNumber>;
            before: z.ZodNumber;
            after: z.ZodNumber;
        }, z.core.$strip>>;
        busChanges: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            fromBusId: z.ZodNullable<z.ZodUUID>;
            toBusId: z.ZodUUID;
            registrationIds: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>>;
        busRemovals: z.ZodArray<z.ZodUUID>;
        diagnostics: z.ZodObject<{
            studentOnlyGroups: z.ZodArray<z.ZodObject<{
                travelGroupId: z.ZodUUID;
                travelGroupName: z.ZodString;
                size: z.ZodNumber;
            }, z.core.$strip>>;
            crossBusGroups: z.ZodArray<z.ZodObject<{
                travelGroupId: z.ZodUUID;
                travelGroupName: z.ZodString;
                busIds: z.ZodArray<z.ZodUUID>;
            }, z.core.$strip>>;
            unseatedRegistrationIds: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>;
        summary: z.ZodObject<{
            groupsPlaced: z.ZodNumber;
            groupsMoved: z.ZodNumber;
            groupsUnchanged: z.ZodNumber;
            groupsPinned: z.ZodNumber;
            roomAssignmentsCleared: z.ZodNumber;
        }, z.core.$strip>;
    }, z.core.$strip>>;
    createdBy: z.ZodNullable<z.ZodString>;
    committedAt: z.ZodNullable<z.ZodDate>;
}, z.core.$strip>;
type PlacementRun = z.infer<typeof placementRunSchema>;
declare const createPlacementRunInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    status: z.ZodDefault<z.ZodEnum<{
        proposed: "proposed";
        committed: "committed";
        discarded: "discarded";
    }>>;
    mode: z.ZodDefault<z.ZodEnum<{
        incremental: "incremental";
        reset: "reset";
    }>>;
    params: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        mode: z.ZodDefault<z.ZodEnum<{
            incremental: "incremental";
            reset: "reset";
        }>>;
        assignBuses: z.ZodDefault<z.ZodBoolean>;
        respectBusCohesion: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    diff: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        hotelChanges: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            size: z.ZodNumber;
            fromEventHotelId: z.ZodNullable<z.ZodUUID>;
            toEventHotelId: z.ZodUUID;
            clearedRoomAssignments: z.ZodNumber;
        }, z.core.$strip>>;
        hotelRemovals: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            clearedRoomAssignments: z.ZodNumber;
        }, z.core.$strip>>;
        unplaceableGroups: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            size: z.ZodNumber;
            reason: z.ZodString;
        }, z.core.$strip>>;
        hotelOccupancy: z.ZodArray<z.ZodObject<{
            eventHotelId: z.ZodUUID;
            hotelName: z.ZodString;
            capacity: z.ZodNullable<z.ZodNumber>;
            before: z.ZodNumber;
            after: z.ZodNumber;
        }, z.core.$strip>>;
        busChanges: z.ZodArray<z.ZodObject<{
            travelGroupId: z.ZodUUID;
            travelGroupName: z.ZodString;
            fromBusId: z.ZodNullable<z.ZodUUID>;
            toBusId: z.ZodUUID;
            registrationIds: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>>;
        busRemovals: z.ZodArray<z.ZodUUID>;
        diagnostics: z.ZodObject<{
            studentOnlyGroups: z.ZodArray<z.ZodObject<{
                travelGroupId: z.ZodUUID;
                travelGroupName: z.ZodString;
                size: z.ZodNumber;
            }, z.core.$strip>>;
            crossBusGroups: z.ZodArray<z.ZodObject<{
                travelGroupId: z.ZodUUID;
                travelGroupName: z.ZodString;
                busIds: z.ZodArray<z.ZodUUID>;
            }, z.core.$strip>>;
            unseatedRegistrationIds: z.ZodArray<z.ZodUUID>;
        }, z.core.$strip>;
        summary: z.ZodObject<{
            groupsPlaced: z.ZodNumber;
            groupsMoved: z.ZodNumber;
            groupsUnchanged: z.ZodNumber;
            groupsPinned: z.ZodNumber;
            roomAssignmentsCleared: z.ZodNumber;
        }, z.core.$strip>;
    }, z.core.$strip>>>;
    createdBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type CreatePlacementRunInput = z.infer<typeof createPlacementRunInputSchema>;

declare const busSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    name: z.ZodString;
    operator: z.ZodNullable<z.ZodString>;
    capacity: z.ZodNullable<z.ZodNumber>;
    transportationType: z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>;
    departurePoint: z.ZodNullable<z.ZodString>;
    departsAt: z.ZodNullable<z.ZodDate>;
    escortSubjects: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
type Bus = z.infer<typeof busSchema>;
declare const createBusInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    name: z.ZodString;
    operator: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    capacity: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    transportationType: z.ZodEnum<{
        personal: "personal";
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>;
    departurePoint: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    departsAt: z.ZodOptional<z.ZodNullable<z.ZodCoercedDate<unknown>>>;
    escortSubjects: z.ZodDefault<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
type CreateBusInput = z.infer<typeof createBusInputSchema>;
declare const busAssignmentSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    busId: z.ZodUUID;
    source: z.ZodEnum<{
        manual: "manual";
        algorithm: "algorithm";
    }>;
    pinned: z.ZodBoolean;
    runId: z.ZodNullable<z.ZodUUID>;
}, z.core.$strip>;
type BusAssignment = z.infer<typeof busAssignmentSchema>;
declare const createBusAssignmentInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    busId: z.ZodUUID;
    source: z.ZodDefault<z.ZodEnum<{
        manual: "manual";
        algorithm: "algorithm";
    }>>;
    pinned: z.ZodDefault<z.ZodBoolean>;
    runId: z.ZodOptional<z.ZodNullable<z.ZodUUID>>;
}, z.core.$strip>;
type CreateBusAssignmentInput = z.infer<typeof createBusAssignmentInputSchema>;

declare const participantLogisticsSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    willAttend: z.ZodBoolean;
    boardedAt: z.ZodNullable<z.ZodDate>;
    boardedBy: z.ZodNullable<z.ZodString>;
    arrivedAt: z.ZodNullable<z.ZodDate>;
    arrivedBy: z.ZodNullable<z.ZodString>;
    badgeIssuedAt: z.ZodNullable<z.ZodDate>;
    badgeIssuedBy: z.ZodNullable<z.ZodString>;
    callStatus: z.ZodEnum<{
        not_called: "not_called";
        call_again: "call_again";
        called: "called";
    }>;
    logisticsCallStatus: z.ZodEnum<{
        not_called: "not_called";
        call_again: "call_again";
        called: "called";
    }>;
    note: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type ParticipantLogistics = z.infer<typeof participantLogisticsSchema>;
declare const upsertParticipantLogisticsInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    willAttend: z.ZodOptional<z.ZodBoolean>;
    boardedAt: z.ZodOptional<z.ZodNullable<z.ZodDate>>;
    boardedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    arrivedAt: z.ZodOptional<z.ZodNullable<z.ZodDate>>;
    arrivedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    badgeIssuedAt: z.ZodOptional<z.ZodNullable<z.ZodDate>>;
    badgeIssuedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    callStatus: z.ZodOptional<z.ZodEnum<{
        not_called: "not_called";
        call_again: "call_again";
        called: "called";
    }>>;
    logisticsCallStatus: z.ZodOptional<z.ZodEnum<{
        not_called: "not_called";
        call_again: "call_again";
        called: "called";
    }>>;
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type UpsertParticipantLogisticsInput = z.infer<typeof upsertParticipantLogisticsInputSchema>;

declare const participantPaymentSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    accommodationStatus: z.ZodNullable<z.ZodEnum<{
        cash: "cash";
        cash_invoice: "cash_invoice";
        bank_transfer: "bank_transfer";
        proforma: "proforma";
        scholarship: "scholarship";
        paid_outbound: "paid_outbound";
        paid_return: "paid_return";
    }>>;
    transportStatus: z.ZodNullable<z.ZodEnum<{
        cash: "cash";
        cash_invoice: "cash_invoice";
        bank_transfer: "bank_transfer";
        proforma: "proforma";
        scholarship: "scholarship";
        paid_outbound: "paid_outbound";
        paid_return: "paid_return";
    }>>;
    recordedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type ParticipantPayment = z.infer<typeof participantPaymentSchema>;
declare const upsertParticipantPaymentInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    registrationId: z.ZodUUID;
    accommodationStatus: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        cash: "cash";
        cash_invoice: "cash_invoice";
        bank_transfer: "bank_transfer";
        proforma: "proforma";
        scholarship: "scholarship";
        paid_outbound: "paid_outbound";
        paid_return: "paid_return";
    }>>>;
    transportStatus: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        cash: "cash";
        cash_invoice: "cash_invoice";
        bank_transfer: "bank_transfer";
        proforma: "proforma";
        scholarship: "scholarship";
        paid_outbound: "paid_outbound";
        paid_return: "paid_return";
    }>>>;
    recordedBy: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
type UpsertParticipantPaymentInput = z.infer<typeof upsertParticipantPaymentInputSchema>;

declare const transportOptionGroupSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    transportationType: z.ZodEnum<{
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>;
    label: z.ZodString;
    required: z.ZodBoolean;
    sortOrder: z.ZodNumber;
    choices: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
type TransportOptionGroup = z.infer<typeof transportOptionGroupSchema>;
declare const createTransportOptionGroupInputSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    transportationType: z.ZodEnum<{
        organized_sofia: "organized_sofia";
        organized_plovdiv: "organized_plovdiv";
    }>;
    label: z.ZodString;
    required: z.ZodDefault<z.ZodBoolean>;
    sortOrder: z.ZodDefault<z.ZodNumber>;
    choices: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
type CreateTransportOptionGroupInput = z.infer<typeof createTransportOptionGroupInputSchema>;

/**
 * One successful write request, as recorded by the global audit middleware
 * (see `backend/src/http/middleware/audit-middleware.ts`). Append-only.
 *
 * It is a record of *what was asked* (method, route, params, body) and by whom,
 * not a field-level before/after diff: every write is recorded, so a field's
 * previous value is simply the previous entry for the same target.
 */
declare const auditActorKindSchema: z.ZodEnum<{
    user: "user";
    service: "service";
}>;
type AuditActorKind = z.infer<typeof auditActorKindSchema>;
/**
 * The backoffice area an audited write belongs to (derived from the action,
 * see `app/audit/auditActions.ts`); `self_service` (shown as
 * Участници) is a participant's own registration and profile changes.
 */
declare const auditModuleSchema: z.ZodEnum<{
    accommodation: "accommodation";
    events: "events";
    system: "system";
    logistics: "logistics";
    scoring: "scoring";
    schedule: "schedule";
    self_service: "self_service";
}>;
type AuditModule = z.infer<typeof auditModuleSchema>;
declare const auditEntrySchema: z.ZodObject<{
    id: z.ZodString;
    seq: z.ZodNumber;
    eventId: z.ZodNullable<z.ZodString>;
    registrationId: z.ZodNullable<z.ZodString>;
    actorSubject: z.ZodString;
    actorKind: z.ZodEnum<{
        user: "user";
        service: "service";
    }>;
    method: z.ZodString;
    route: z.ZodString;
    params: z.ZodRecord<z.ZodString, z.ZodString>;
    body: z.ZodNullable<z.ZodUnknown>;
    status: z.ZodNumber;
    createdAt: z.ZodDate;
}, z.core.$strip>;
type AuditEntry = z.infer<typeof auditEntrySchema>;
declare const createAuditEntryInputSchema: z.ZodObject<{
    params: z.ZodRecord<z.ZodString, z.ZodString>;
    status: z.ZodNumber;
    registrationId: z.ZodNullable<z.ZodString>;
    eventId: z.ZodNullable<z.ZodString>;
    actorKind: z.ZodEnum<{
        user: "user";
        service: "service";
    }>;
    actorSubject: z.ZodString;
    method: z.ZodString;
    route: z.ZodString;
    body: z.ZodNullable<z.ZodUnknown>;
}, z.core.$strip>;
type CreateAuditEntryInput = z.infer<typeof createAuditEntryInputSchema>;

/** One page of the log, newest first. */
declare const logtoNotificationPageSchema: z.ZodObject<{
    entries: z.ZodArray<z.ZodObject<{
        id: z.ZodNumber;
        receivedAt: z.ZodString;
        surface: z.ZodEnum<{
            connector: "connector";
            hook: "hook";
        }>;
        handler: z.ZodString;
        trigger: z.ZodNullable<z.ZodString>;
        subject: z.ZodNullable<z.ZodString>;
        logtoUserId: z.ZodNullable<z.ZodString>;
        outcome: z.ZodEnum<{
            success: "success";
            no_op: "no_op";
            skipped: "skipped";
            failed: "failed";
            rejected: "rejected";
        }>;
        detail: z.ZodNullable<z.ZodString>;
        durationMs: z.ZodNullable<z.ZodNumber>;
        statusCode: z.ZodNumber;
        appSha: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    total: z.ZodNumber;
    page: z.ZodNumber;
    size: z.ZodNumber;
}, z.core.$strip>;
type LogtoNotificationPage = z.infer<typeof logtoNotificationPageSchema>;
/**
 * `GET /logto-notifications` filters. Every given filter must match; a
 * repeated one matches any of its values. Newest first, paged by `page`.
 */
declare const listLogtoNotificationsQuerySchema: z.ZodObject<{
    q: z.ZodOptional<z.ZodString>;
    surface: z.ZodOptional<z.ZodEnum<{
        connector: "connector";
        hook: "hook";
    }>>;
    handler: z.ZodOptional<z.ZodPipe<z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>, z.ZodTransform<string[], string | string[]>>>;
    trigger: z.ZodOptional<z.ZodPipe<z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>, z.ZodTransform<string[], string | string[]>>>;
    outcome: z.ZodOptional<z.ZodPipe<z.ZodUnion<readonly [z.ZodEnum<{
        success: "success";
        no_op: "no_op";
        skipped: "skipped";
        failed: "failed";
        rejected: "rejected";
    }>, z.ZodArray<z.ZodEnum<{
        success: "success";
        no_op: "no_op";
        skipped: "skipped";
        failed: "failed";
        rejected: "rejected";
    }>>]>, z.ZodTransform<("success" | "no_op" | "skipped" | "failed" | "rejected")[], "success" | "no_op" | "skipped" | "failed" | "rejected" | ("success" | "no_op" | "skipped" | "failed" | "rejected")[]>>>;
    from: z.ZodOptional<z.ZodISODateTime>;
    to: z.ZodOptional<z.ZodISODateTime>;
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    size: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
type ListLogtoNotificationsQuery = z.infer<typeof listLogtoNotificationsQuerySchema>;

declare const scheduleSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    eventId: z.ZodUUID;
    visible: z.ZodBoolean;
    timelineLocked: z.ZodBoolean;
}, z.core.$strip>;
type Schedule = z.infer<typeof scheduleSchema>;
type CreateScheduleInput = Pick<Schedule, "eventId">;
declare const scheduleLocationDataSchema: z.ZodObject<{
    scheduleId: z.ZodUUID;
    name: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
declare const scheduleLocationSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    scheduleId: z.ZodUUID;
    name: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
type ScheduleLocation = z.infer<typeof scheduleLocationSchema>;
type CreateScheduleLocationInput = z.infer<typeof scheduleLocationDataSchema>;
declare const scheduleEntryDataSchema: z.ZodObject<{
    scheduleId: z.ZodUUID;
    date: z.ZodString;
    startTime: z.ZodNullable<z.ZodString>;
    endTime: z.ZodNullable<z.ZodString>;
    title: z.ZodString;
    locationId: z.ZodNullable<z.ZodUUID>;
    audiences: z.ZodArray<z.ZodEnum<{
        jury: "jury";
        students: "students";
        teachers: "teachers";
        parents: "parents";
        chaperones: "chaperones";
        staff: "staff";
    }>>;
    description: z.ZodString;
    notes: z.ZodString;
    links: z.ZodArray<z.ZodString>;
    hidden: z.ZodBoolean;
    shownAt: z.ZodNullable<z.ZodDate>;
    changedAt: z.ZodNullable<z.ZodDate>;
    withdrawnAt: z.ZodNullable<z.ZodDate>;
    updatedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
declare const scheduleEntrySchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    scheduleId: z.ZodUUID;
    date: z.ZodString;
    startTime: z.ZodNullable<z.ZodString>;
    endTime: z.ZodNullable<z.ZodString>;
    title: z.ZodString;
    locationId: z.ZodNullable<z.ZodUUID>;
    audiences: z.ZodArray<z.ZodEnum<{
        jury: "jury";
        students: "students";
        teachers: "teachers";
        parents: "parents";
        chaperones: "chaperones";
        staff: "staff";
    }>>;
    description: z.ZodString;
    notes: z.ZodString;
    links: z.ZodArray<z.ZodString>;
    hidden: z.ZodBoolean;
    shownAt: z.ZodNullable<z.ZodDate>;
    changedAt: z.ZodNullable<z.ZodDate>;
    withdrawnAt: z.ZodNullable<z.ZodDate>;
    updatedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
type ScheduleEntry = z.infer<typeof scheduleEntrySchema>;
type CreateScheduleEntryInput = z.infer<typeof scheduleEntryDataSchema>;
/** An Owner of an entry, with the Task they have in it. */
declare const scheduleEntryOwnerSchema: z.ZodObject<{
    entryId: z.ZodUUID;
    ownerSubject: z.ZodString;
    task: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
type ScheduleEntryOwner = z.infer<typeof scheduleEntryOwnerSchema>;
/** One write to an entry (`schedule_entry_changes`). */
declare const scheduleEntryChangeSchema: z.ZodObject<{
    id: z.ZodUUID;
    entryId: z.ZodUUID;
    actorSubject: z.ZodString;
    action: z.ZodEnum<{
        hidden: "hidden";
        created: "created";
        copied: "copied";
        updated: "updated";
        moved: "moved";
        shown: "shown";
        withdrawn: "withdrawn";
        restored: "restored";
        owners: "owners";
    }>;
    changes: z.ZodArray<z.ZodObject<{
        field: z.ZodEnum<{
            date: "date";
            startTime: "startTime";
            endTime: "endTime";
            title: "title";
            audiences: "audiences";
            description: "description";
            notes: "notes";
            links: "links";
            owners: "owners";
            location: "location";
        }>;
        from: z.ZodUnknown;
        to: z.ZodUnknown;
    }, z.core.$strip>>;
    createdAt: z.ZodDate;
}, z.core.$strip>;
type ScheduleEntryChange = z.infer<typeof scheduleEntryChangeSchema>;
type CreateScheduleEntryChangeInput = Pick<ScheduleEntryChange, "entryId" | "actorSubject" | "action" | "changes">;

/**
 * One Team member of an event: a Logto account added by hand. Being on the
 * team grants no permission (ADR 0009).
 */
declare const eventTeamMemberSchema: z.ZodObject<{
    eventId: z.ZodUUID;
    memberSubject: z.ZodString;
    addedBy: z.ZodString;
    createdAt: z.ZodDate;
}, z.core.$strip>;
type EventTeamMember = z.infer<typeof eventTeamMemberSchema>;

declare const workDeclarationSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    name: z.ZodString;
    description: z.ZodString;
    validityDays: z.ZodNullable<z.ZodNumber>;
    archivedAt: z.ZodNullable<z.ZodDate>;
}, z.core.$strip>;
type WorkDeclaration = z.infer<typeof workDeclarationSchema>;
type CreateWorkDeclarationInput = Pick<WorkDeclaration, "name" | "description" | "validityDays">;
declare const workDeclarationSignatureDataSchema: z.ZodObject<{
    declarationId: z.ZodUUID;
    subject: z.ZodString;
    signedOn: z.ZodString;
    recordedBy: z.ZodString;
}, z.core.$strip>;
declare const workDeclarationSignatureSchema: z.ZodObject<{
    id: z.ZodString;
    createdAt: z.ZodDate;
    updatedAt: z.ZodDate;
    declarationId: z.ZodUUID;
    subject: z.ZodString;
    signedOn: z.ZodString;
    recordedBy: z.ZodString;
}, z.core.$strip>;
type WorkDeclarationSignature = z.infer<typeof workDeclarationSignatureSchema>;
type CreateWorkDeclarationSignatureInput = z.infer<typeof workDeclarationSignatureDataSchema>;

/**
 * Generic, storage-agnostic data-access port. Inner layers depend only on this
 * interface and its plain types — never on a concrete driver (Postgres/Drizzle
 * live behind the implementation). The concrete adapter maps a logical table
 * name to its storage table.
 *
 * Field names in constraints/order refer to the ENTITY field names (the same
 * names used on domain entities); the adapter maps them to physical columns.
 */
type FilterOperator = "eq" | "ne" | "lt" | "lte" | "gt" | "gte" | "in" | "like";
interface QueryConstraint {
    field: string;
    operator: FilterOperator;
    value: unknown;
}
interface PaginationOptions {
    limit?: number;
    offset?: number;
}
interface OrderByOptions {
    field: string;
    direction: "asc" | "desc";
}
interface QueryOptions {
    constraints?: QueryConstraint[];
    /**
     * Rows must also match at least one of these groups (each group's
     * constraints are AND-ed, the groups OR-ed). Empty or absent = no extra
     * condition.
     */
    anyOf?: QueryConstraint[][];
    pagination?: PaginationOptions;
    orderBy?: OrderByOptions;
    columns?: string[];
}
/** Transaction isolation levels (a subset the underlying store supports). */
type IsolationLevel = "read committed" | "repeatable read" | "serializable";
interface TransactionOptions {
    /**
     * When "serializable", the adapter also transparently retries the unit of
     * work a few times on serialization failures — so callers can express a
     * "check-then-write" invariant safely without hand-rolling retry loops.
     */
    isolationLevel?: IsolationLevel;
}
interface DatabaseService {
    /** Fetch a single record by its primary key. */
    get<T>(table: string, id: string): Promise<T | null>;
    /** Fetch the first record matching the given constraints. */
    findOne<T>(table: string, constraints: QueryConstraint[]): Promise<T | null>;
    /** Fetch records matching the given options (constraints, order, paging). */
    getAll<T>(table: string, options?: QueryOptions): Promise<T[]>;
    /** Insert a record and return the stored row. */
    create<T>(table: string, data: Record<string, unknown>): Promise<T>;
    /** Update a record by primary key and return the stored row (or null). */
    update<T>(table: string, id: string, data: Record<string, unknown>): Promise<T | null>;
    /**
     * Insert a record, doing nothing on conflict against `conflictTarget`
     * (entity field names). Returns the inserted row, or null if it already
     * existed. Idempotent.
     */
    upsert<T>(table: string, data: Record<string, unknown>, conflictTarget: string[]): Promise<T | null>;
    /**
     * Insert a record, or — on conflict against `conflictTarget` (entity field
     * names) — UPDATE every other supplied field to the new values. A single
     * atomic statement (`INSERT … ON CONFLICT DO UPDATE`), so it is race-free
     * where a read-then-write would not be. Always returns the stored row.
     */
    upsertMerge<T>(table: string, data: Record<string, unknown>, conflictTarget: string[]): Promise<T>;
    /** Delete every record matching the constraints (at least one is required). */
    deleteMany(table: string, constraints: QueryConstraint[]): Promise<void>;
    /** Delete a record by primary key. */
    delete(table: string, id: string): Promise<void>;
    /**
     * Run `work` inside a database transaction: all writes commit together or
     * roll back together (including on a thrown error). The `tx` handed to `work`
     * is a {@link DatabaseService} bound to the transaction — use it (and repos
     * built on it) for every read/write that must be atomic.
     */
    transaction<T>(work: (tx: DatabaseService) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

interface LoggerService {
    info(...args: any[]): void;
    warn(...args: any[]): void;
    error(...args: any[]): void;
    debug(...args: any[]): void;
}

interface RateLimitResult {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetAt: number;
    retryAfterSeconds: number;
}
interface RateLimitService {
    consume(payload: {
        key: string;
        limit: number;
        windowMs: number;
    }): Promise<RateLimitResult>;
}

/**
 * The kind of caller behind a validated access token.
 * - "user": an end user (Logto authorization-code flow).
 * - "service": another microservice (Logto machine-to-machine, added in Phase 4).
 */
type PrincipalType = "user" | "service";
/**
 * A validated, framework-agnostic caller identity derived from a Logto access
 * token. Downstream authorization decisions are made against this — never
 * against a raw token.
 */
interface Principal {
    type: PrincipalType;
    /** Logto `sub`: the user id (user tokens) or application id (service tokens). */
    subject: string;
    /** Granted scopes from the token's `scope` claim. */
    scopes: string[];
    /** OAuth client id (`client_id`), when present. */
    clientId?: string;
}
/**
 * Validates a bearer access token and resolves it to a {@link Principal}.
 * Implementations are stateless (no session store) and validate signature via
 * the identity provider's JWKS. Throws {@link TokenVerificationError} on any
 * invalid token.
 */
interface TokenVerifier {
    verify(token: string): Promise<Principal>;
}

/**
 * A participant profile as owned by Logto (the source of truth). This is a
 * read-model fetched on demand — never persisted here as authoritative data.
 * Consumers needing participant data read it through this port (or from Logto
 * directly); the registration service must not proxy or duplicate it.
 *
 * Fields mirror the legacy `AccountMetadata` (now owned by Logto): phone is the
 * identifier, names/DOB/sex are profile data, and github/discord come from the
 * social connector identities.
 */
interface ParticipantProfile {
    /** Logto user id (matches the token subject). */
    id: string;
    username: string | null;
    email: string | null;
    phone: string | null;
    /** Display name, plus the split name parts when available. */
    name: string | null;
    givenName: string | null;
    middleName: string | null;
    familyName: string | null;
    /** ISO date string (OIDC `birthdate`). */
    birthdate: string | null;
    /** OIDC `gender` (the legacy `sex`). */
    gender: string | null;
    githubUsername: string | null;
    discordId: string | null;
    avatar: string | null;
    /** Extended/custom fields stored on the Logto user. */
    customData: Record<string, unknown>;
}
/** A complete Logto account directory entry, including account age and staff status. */
interface DirectoryAccount extends ParticipantProfile {
    /** When the Logto account was created. */
    createdAt: Date;
    /** True when the user holds at least one Logto user role (staff). */
    hasRole: boolean;
}
/**
 * One of our roles: a Logto User role that carries at least one permission of
 * the registration API resource, with the accounts holding it.
 */
interface DirectoryRole {
    id: string;
    name: string;
    /** Only the permissions of our API resource. */
    permissions: string[];
    subjects: string[];
}
interface PatchParticipantProfileFields {
    givenName?: string | undefined;
    middleName?: string | undefined;
    familyName?: string | undefined;
    birthdate?: string | undefined;
    gender?: "male" | "female" | undefined;
}
/** An exact e-mail and/or phone, as typed at a desk. */
interface ExactParticipantIdentifier {
    email?: string | undefined;
    phone?: string | undefined;
}
/** A new account that signs in with a password (a Team member or a juror). */
interface CreateSignInAccountInput {
    email: string;
    phone: string;
    givenName: string;
    familyName: string;
    password: string;
}
interface CreateParticipantAccountInput {
    email: string;
    phone: string;
    /** The two names at least; a coach Substitution has only those (ADR 0011). */
    profile: PatchParticipantProfileFields & {
        givenName: string;
        familyName: string;
    };
}
/**
 * Reads participant identity/profile data from the source of truth (Logto),
 * keeping the ownership an implementation detail behind this interface.
 */
interface ParticipantDirectory {
    ensureAllIds(subjects: string[], batchSize?: number): Promise<void>;
    findById(subject: string): Promise<ParticipantProfile | null>;
    /** Bypasses any cached profile so registration checks see the latest data. */
    findByIdFresh?(subject: string): Promise<ParticipantProfile | null>;
    /**
     * All users whose roles grant the given API scope (e.g. `scoring:jury` to
     * list judges). Resolved via the Management API's roles → scopes → users.
     */
    listByScope(scopeName: string): Promise<ParticipantProfile[]>;
    /**
     * All users whose roles grant at least one of the given scopes, resolved
     * with one pass over the roles and their scopes (cheaper than one
     * `listByScope` per scope).
     */
    listByAnyScope(scopeNames: readonly string[]): Promise<ParticipantProfile[]>;
    /** Our roles (see `DirectoryRole`), each with the accounts holding it. */
    listRoles(): Promise<DirectoryRole[]>;
    /** Gives the account one more role; the roles it already has are kept. */
    assignRole(subject: string, roleId: string): Promise<void>;
    /** Takes one role from the account; its other roles are kept. */
    removeRole(subject: string, roleId: string): Promise<void>;
    /** Accounts whose name, username, e-mail or phone contains `query`, at most `limit`. */
    searchAccounts(query: string, limit: number): Promise<ParticipantProfile[]>;
    /** Every Logto user account, with creation time and whether it holds any user role. */
    listAccounts(): Promise<DirectoryAccount[]>;
    /**
     * The one account whose e-mail or phone equals the given value exactly, or
     * null. Throws when the e-mail and the phone belong to different accounts.
     */
    lookupByExactIdentifier(query: ExactParticipantIdentifier): Promise<ParticipantProfile | null>;
    /** Every account whose e-mail or phone equals one of the given values exactly. */
    findByIdentifiers(query: ExactParticipantIdentifier): Promise<ParticipantProfile[]>;
    /**
     * Creates an account that signs in with `password`. Never reuses an
     * existing one: a taken e-mail or phone is an `InvalidDirectoryInputError`.
     */
    createSignInAccount(input: CreateSignInAccountInput): Promise<ParticipantProfile>;
    /**
     * Creates a sign-in account for a participant registered at a desk (staff
     * never change the e-mail or phone afterwards). When Logto already has the
     * e-mail or phone, that account is reused and `created` is false.
     */
    createUser(input: CreateParticipantAccountInput): Promise<{
        profile: ParticipantProfile;
        created: boolean;
    }>;
    patchById(subject: string, fields: PatchParticipantProfileFields): Promise<boolean>;
    /**
     * Sets the display name and the given and family name in the profile (its
     * other fields are kept). Returns false when the user doesn't exist.
     */
    renameById(subject: string, names: {
        name: string;
        givenName: string;
        familyName: string;
    }): Promise<boolean>;
    /**
     * Merges the given top-level keys into the user's `customData` (other keys
     * are kept). Returns false when the user doesn't exist.
     */
    mergeCustomData(subject: string, data: Record<string, unknown>): Promise<boolean>;
}

/** What happened to a participant's scoring, as reported by the REST writes. */
type ScoringChangeKind = "draft" | "finished" | "turned_in" | "corrected";
interface ScoringChange {
    registrationId: string;
    kind: ScoringChangeKind;
    /** Who made the change (a juror, the desk, or an organizer). */
    actorSubject: string;
    /** Whose scores changed, when it was scores. */
    jurySubject?: string;
}
/**
 * Records that a participant's scoring changed, after the write committed.
 * Fire-and-forget: it never fails the request.
 */
interface ScoringChangeNotifier {
    scoringChanged(change: ScoringChange): void;
}
/** One recorded change; `id` grows with every change, so a client can skip repeats. */
interface ScoringActivityEntry extends ScoringChange {
    id: number;
    at: Date;
}
/**
 * The recent scoring changes, which organizers' scoring board polls for its
 * „Активност на живо“ feed. Process-local and short-lived
 * (`infrastructure/cache/scoring-activity-log.ts`): it only feeds the feed,
 * never the scores.
 */
interface ScoringActivityLog extends ScoringChangeNotifier {
    /** The changes recorded at or after `from`, oldest first. */
    since(from: Date): ScoringActivityEntry[];
}

/**
 * A social connector offered by the Logto tenant, reduced to what a first-party
 * app needs to render a "link account" affordance and start the flow.
 */
interface SocialConnectorSummary {
    /** Connector instance id — passed as `connectorId` when starting a link. */
    id: string;
    /** Stable identity key (e.g. `github`, `discord`); how identities are keyed. */
    target: string;
    name: string;
    logo: string;
    logoDark?: string;
}
/**
 * Whether self-service social linking is usable right now, plus the connectors
 * to offer. `available` folds together "Account API enabled" and "social
 * identities editable" so the client gets a single boolean.
 */
interface AccountLinkingOptions {
    available: boolean;
    connectors: SocialConnectorSummary[];
}
/**
 * Reads the Logto tenant's account-center configuration and social connectors.
 * These live on Logto's `.well-known/*` endpoints, which are **same-origin only**
 * (no CORS) — so a browser SPA on another origin can't read them directly. This
 * port lets the backend read them server-to-server and expose the result on its
 * own origin.
 */
interface AccountCenterDirectory {
    getLinkingOptions(): Promise<AccountLinkingOptions>;
}

/**
 * Read access to the Logto notification log kept by the webhooks-handler
 * service (an outbound, token-secured REST dependency — see
 * `outbound-service-directory.ts`).
 */
interface LogtoNotificationLog {
    /**
     * One page of the entries matching every given filter, newest first. `q`
     * (3+ characters) matches entries whose Logto user id equals it or whose
     * subject contains it.
     *
     * @throws LogtoNotificationsNotConfiguredError when the integration has no URL/token
     * @throws LogtoNotificationsUnavailableError when the service fails or is unreachable
     */
    search(filter: ListLogtoNotificationsQuery): Promise<LogtoNotificationPage>;
}

interface SubstitutionInput {
    source: Registration;
    replacementSubject: string;
    participantCode: string;
}
/** Pure policy: no directory calls or database writes. */
interface SubstitutionStrategy {
    /**
     * The newcomer's registration: what belongs to the place they take. What
     * is theirs (category, grade, T-shirt, diet, parent) is left empty for the
     * completion (ADR 0011).
     */
    createRegistration(input: SubstitutionInput): RegistrationData;
    resolveRoom(sourceGender: string | null, replacementGender: "male" | "female" | null, sourceRoomId: string | null): {
        removeSourceAssignment: boolean;
        replacementRoomId: string | null;
    };
}

/** The current time, injectable so time-dependent rules (Schedule marks) are testable. */
interface Clock {
    now(): Date;
}

/** One event's stored Schedule parts; `schedule` is null while none exists. */
interface ScheduleSnapshot {
    schedule: Schedule | null;
    locations: ScheduleLocation[];
    entries: ScheduleEntry[];
    owners: ScheduleEntryOwner[];
}
/**
 * The per-event cache of the stored Schedule that the read use-cases share.
 * Snapshots are read-only: a reader must not mutate what `get` returns.
 *
 * `generation` and `store` guard against a race: a reader takes the generation
 * before it loads, and `store` drops the snapshot if `invalidate` ran since. So
 * a read that overlapped a write cannot leave the old state cached.
 */
interface ScheduleCache {
    get(eventId: string): ScheduleSnapshot | undefined;
    generation(eventId: string): number;
    store(eventId: string, snapshot: ScheduleSnapshot, generation: number): void;
    /** Drops the event's snapshot and bumps its generation. Call after a write commits. */
    invalidate(eventId: string): void;
}

interface ServiceHost {
    getDatabaseService: () => DatabaseService;
    getLoggerService: () => LoggerService;
    getRateLimitService: () => RateLimitService;
    getTokenVerifier: () => TokenVerifier;
    getParticipantDirectory: () => ParticipantDirectory;
    getAccountCenterDirectory: () => AccountCenterDirectory;
    getLogtoNotificationLog: () => LogtoNotificationLog;
}

/**
 * Generic repository over the {@link DatabaseService}, parameterized by a domain
 * entity and its create-input shape. Specific repositories are built on top of
 * this (see {@link EventRepository} etc.) and extend it with domain-specific
 * queries when they need something more than the generic operations.
 */
interface GenericRepository<TEntity, TCreateInput> {
    get(id: string): Promise<TEntity | null>;
    findOne(constraints: QueryConstraint[]): Promise<TEntity | null>;
    getAll(options?: QueryOptions): Promise<TEntity[]>;
    create(data: TCreateInput): Promise<TEntity>;
    update(id: string, data: Partial<TEntity>): Promise<TEntity | null>;
    delete(id: string): Promise<void>;
}

interface CategoryRepository extends GenericRepository<Category, CreateCategoryInput> {
    listByEventType(eventTypeId: string): Promise<Category[]>;
    listByEvent(eventId: string): Promise<Category[]>;
    findByTypeAndSlug(eventTypeId: string, slug: string): Promise<Category | null>;
}

interface CriterionRepository extends GenericRepository<Criterion, CreateCriterionInput> {
    listByEvent(eventId: string | null): Promise<Criterion[]>;
    listByEventCategory(eventId: string | null, categoryId: string): Promise<Criterion[]>;
}

interface EventRepository extends GenericRepository<Event, CreateEventInput> {
    findBySlug(slug: string): Promise<Event | null>;
}

interface EventScoringConfigRepository extends GenericRepository<EventScoringConfig, CreateEventScoringConfigInput> {
    listByEvent(eventId: string): Promise<EventScoringConfig[]>;
    /** The config for an exact scope, or null. `subcategoryId` null = category-level. */
    findScope(eventId: string, categoryId: string, subcategoryId: string | null): Promise<EventScoringConfig | null>;
}

interface EventTypeRepository extends GenericRepository<EventType, CreateEventTypeInput> {
    findByName(name: string): Promise<EventType | null>;
}

interface JuryAssignmentRepository extends GenericRepository<JuryAssignment, CreateJuryAssignmentInput> {
    listByEvent(eventId: string): Promise<JuryAssignment[]>;
    listByJury(eventId: string, jurySubject: string): Promise<JuryAssignment[]>;
    /** Every assignment for a jury member across all events (their queue). */
    listBySubject(jurySubject: string): Promise<JuryAssignment[]>;
}

interface ParticipantGroupRepository extends GenericRepository<ParticipantGroup, CreateParticipantGroupInput> {
    listByEventCategory(eventId: string, categoryId: string): Promise<ParticipantGroup[]>;
    /** Find a group by its external id within an event (for idempotent imports). */
    findByExternalId(eventId: string, externalId: string): Promise<ParticipantGroup | null>;
}

/**
 * Local, non-authoritative reference to a participant known to this domain.
 * Holds ONLY the Logto subject (a foreign reference) plus onboarding
 * timestamps — deliberately no profile data. Profile data is owned by Logto and
 * read through the ParticipantDirectory port.
 */
interface ParticipantReference {
    logtoSubject: string;
    /**
     * Global 5-digit participant id — unique across participants and stable for a
     * person across every event. `null` until their first registration allocates
     * one (see {@link ParticipantRepository.ensureCode}).
     */
    code: string | null;
    createdAt: Date;
    updatedAt: Date;
}
interface CreateParticipantInput {
    logtoSubject: string;
}
interface ParticipantRepository extends GenericRepository<ParticipantReference, CreateParticipantInput> {
    /** Idempotently record that a Logto subject has onboarded into this domain. */
    ensure(logtoSubject: string): Promise<void>;
    exists(logtoSubject: string): Promise<boolean>;
    findBySubject(logtoSubject: string): Promise<ParticipantReference | null>;
    /** The participant holding this 5-digit code, if any. */
    findByCode(code: string): Promise<ParticipantReference | null>;
    /**
     * Return the participant's global 5-digit code, allocating a unique one on
     * first call (idempotent thereafter). The participant row must already exist
     * (provisioning ensures it). Run inside a transaction when the caller also
     * writes dependent rows (e.g. registration).
     */
    ensureCode(logtoSubject: string): Promise<string>;
}

interface PhaseRepository extends GenericRepository<Phase, CreatePhaseInput> {
    listByEvent(eventId: string): Promise<Phase[]>;
}

interface CreateParticipationInput extends ParticipationFields {
    registrationId: string;
    isMain: boolean;
}
interface ParticipationRepository extends GenericRepository<Participation, CreateParticipationInput> {
    /**
     * The participations of these registrations, each registration's main one
     * first (then oldest first). Batched, so a whole event is one round trip per
     * chunk, not one per registration.
     */
    listByRegistrationIds(registrationIds: string[]): Promise<Participation[]>;
    /**
     * Set fields on a registration's main participation (bumping its
     * `updatedAt`). Null when the registration has no main participation.
     */
    updateMain(registrationId: string, fields: ParticipationFields): Promise<Participation | null>;
}

/**
 * Every read returns registrations with their `participations` loaded (main
 * first), except reads that name `columns`, which stay light. The fields that
 * live on the main participation (`categoryId`, `subcategoryId`,
 * `participantGroupId`, `turnedInAt`, `certificateWritten`) are not
 * registration fields: they cannot be used in constraints or updates here, use
 * the `ParticipationRepository`.
 */
interface RegistrationRepository extends Omit<GenericRepository<Registration, CreateRegistrationInput>, "update"> {
    /**
     * Creates the registration and its main participation atomically, inside or
     * outside a unit of work.
     */
    create(data: CreateRegistrationInput): Promise<Registration>;
    /** Stamps it as changed, when what changed has no row left to say so. */
    touch(id: string): Promise<void>;
    update(id: string, data: Partial<RegistrationData>): Promise<Registration | null>;
    /** Current active registration, or null if the participant has none. */
    findBySubjectAndEvent(logtoSubject: string, eventId: string): Promise<Registration | null>;
    /** Historical admin cancellation, which permanently blocks re-registration. */
    findAdminCancelledBySubjectAndEvent(logtoSubject: string, eventId: string): Promise<Registration | null>;
    listByEvent(eventId: string): Promise<Registration[]>;
    /** Number of the event's registrations with status `confirmed` (all roles). */
    countConfirmedByEvent(eventId: string): Promise<number>;
    listBySubject(logtoSubject: string): Promise<Registration[]>;
    /** Distinct Logto subjects referenced by participant or guardian registrations, regardless of status. */
    listSubjectsWithRegistrations(): Promise<string[]>;
    /** Cancel a registration as part of a substitution, embedding snapshot metadata. */
    cancelWithSubstitutionMetadata(id: string, data: {
        cancellationReason: string;
        cancelledAt: Date;
        cancelledBySubject: string;
    }): Promise<Registration | null>;
}

interface SchoolCity {
    settlement: string;
    region: string;
}
interface ListSchoolsFilter {
    region?: string;
    city?: string;
    /** Exact school type, e.g. „профилирана гимназия“. */
    type?: string;
    search?: string;
    status?: SchoolOperationStatus | "all";
}
interface SchoolRepository extends GenericRepository<School, CreateSchoolInput> {
    listByRegion(region: string): Promise<School[]>;
    listByCity(settlement: string): Promise<School[]>;
    /** Distinct { settlement, region } pairs, ordered by settlement. */
    listCities(): Promise<SchoolCity[]>;
    /** Distinct school types in use, ordered alphabetically. */
    listTypes(): Promise<string[]>;
    /** Search and filter schools */
    searchSchools(filter: ListSchoolsFilter): Promise<School[]>;
}

interface ScoreRepository extends GenericRepository<Score, CreateScoreInput> {
    /** The score for an exact (registration, criterion, jury) key, or null. */
    findByKey(registrationId: string, criterionId: string, jurySubject: string): Promise<Score | null>;
    /** All scores for a registration (every jury, every criterion). */
    listByRegistration(registrationId: string): Promise<Score[]>;
    /** Scores for a set of registrations (fed to the scoring engine). */
    listByRegistrationIds(registrationIds: string[]): Promise<Score[]>;
    /** Insert, or update value/isFinished/source, on the unique key. */
    upsertScore(input: CreateScoreInput): Promise<Score>;
    /** Replace every non-jury score for one registration + criterion. */
    replaceAutomaticScore(input: CreateScoreInput): Promise<Score>;
}

interface SubcategoryRepository extends GenericRepository<Subcategory, CreateSubcategoryInput> {
    listByCategory(categoryId: string): Promise<Subcategory[]>;
}

interface CategoryLabelRepository extends GenericRepository<CategoryLabel, CreateCategoryLabelInput> {
    /** One category's labels, in the order they are shown. */
    listByCategory(categoryId: string): Promise<CategoryLabel[]>;
    /**
     * The labels of these categories, each category's in shown order. Batched:
     * a whole list of categories is one query per chunk, not one per category.
     */
    listByCategories(categoryIds: string[]): Promise<CategoryLabel[]>;
    /** These labels by id, in one batched read (missing ids are simply absent). */
    listByIds(ids: string[]): Promise<CategoryLabel[]>;
}

/**
 * Repository ports for the accommodation & logistics module. Grouped in one file
 * because they are one bounded context read and written together; each is still
 * its own interface so the seam stays per-aggregate.
 */
interface HotelRepository extends GenericRepository<Hotel, CreateHotelInput> {
    listAll(): Promise<Hotel[]>;
    findByName(name: string): Promise<Hotel | null>;
}
interface EventHotelRepository extends GenericRepository<EventHotel, CreateEventHotelInput> {
    listByEvent(eventId: string): Promise<EventHotel[]>;
    findByEventAndHotel(eventId: string, hotelId: string): Promise<EventHotel | null>;
}
interface RoomRepository extends GenericRepository<Room, CreateRoomInput> {
    listByEventHotel(eventHotelId: string): Promise<Room[]>;
    listByEventHotels(eventHotelIds: string[]): Promise<Room[]>;
}
interface RoomAssignmentRepository extends GenericRepository<RoomAssignment, CreateRoomAssignmentInput> {
    listByRooms(roomIds: string[]): Promise<RoomAssignment[]>;
    listByRegistrations(registrationIds: string[]): Promise<RoomAssignment[]>;
    findByRegistration(registrationId: string): Promise<RoomAssignment | null>;
    deleteByRegistrations(registrationIds: string[]): Promise<void>;
    /** Moves a participant into a room, replacing any room they already had. */
    assign(input: CreateRoomAssignmentInput): Promise<RoomAssignment>;
}
interface TravelGroupRepository extends GenericRepository<TravelGroup, CreateTravelGroupInput> {
    listByEvent(eventId: string): Promise<TravelGroup[]>;
    findByEventAndSchool(eventId: string, schoolId: string): Promise<TravelGroup | null>;
    findByOwnerRegistration(registrationId: string): Promise<TravelGroup | null>;
    /**
     * Insert-or-return for a school's group, atomic on `(eventId, schoolId)` — so
     * two concurrent syncs can't mint two groups for one school.
     */
    ensureForSchool(input: CreateTravelGroupInput): Promise<TravelGroup>;
    /** Same, keyed on the owning registration (singleton, no-school groups). */
    ensureForOwner(input: CreateTravelGroupInput): Promise<TravelGroup>;
}
interface TravelGroupOverrideRepository extends GenericRepository<TravelGroupOverride, CreateTravelGroupOverrideInput> {
    listByGroups(travelGroupIds: string[]): Promise<TravelGroupOverride[]>;
    listByRegistrations(registrationIds: string[]): Promise<TravelGroupOverride[]>;
    findByRegistration(registrationId: string): Promise<TravelGroupOverride | null>;
    /** Sets (or replaces) where a registration is forced to sit. */
    set(input: CreateTravelGroupOverrideInput): Promise<TravelGroupOverride>;
    clearForRegistration(registrationId: string): Promise<void>;
}
interface GroupPlacementRepository extends GenericRepository<GroupPlacement, CreateGroupPlacementInput> {
    listByEvent(eventId: string): Promise<GroupPlacement[]>;
    listByEventHotel(eventHotelId: string): Promise<GroupPlacement[]>;
    findByTravelGroup(travelGroupId: string): Promise<GroupPlacement | null>;
    /** Atomic insert-or-update on the `travelGroupId` unique key. */
    place(input: CreateGroupPlacementInput): Promise<GroupPlacement>;
    deleteByTravelGroup(travelGroupId: string): Promise<void>;
}
interface PlacementRunRepository extends GenericRepository<PlacementRun, CreatePlacementRunInput> {
    listByEvent(eventId: string): Promise<PlacementRun[]>;
    findLatestProposed(eventId: string): Promise<PlacementRun | null>;
}
interface BusRepository extends GenericRepository<Bus, CreateBusInput> {
    listByEvent(eventId: string): Promise<Bus[]>;
    findByEventAndName(eventId: string, name: string): Promise<Bus | null>;
}
interface TransportOptionGroupRepository extends GenericRepository<TransportOptionGroup, CreateTransportOptionGroupInput> {
    /** All groups of an event, ordered by route then `sortOrder`. */
    listByEvent(eventId: string): Promise<TransportOptionGroup[]>;
}
interface BusAssignmentRepository extends GenericRepository<BusAssignment, CreateBusAssignmentInput> {
    listByEvent(eventId: string): Promise<BusAssignment[]>;
    listByBus(busId: string): Promise<BusAssignment[]>;
    findByRegistration(registrationId: string): Promise<BusAssignment | null>;
    /** Atomic insert-or-update on the `registrationId` unique key. */
    assign(input: CreateBusAssignmentInput): Promise<BusAssignment>;
    deleteByRegistrations(registrationIds: string[]): Promise<void>;
}
interface ParticipantLogisticsRepository extends GenericRepository<ParticipantLogistics, UpsertParticipantLogisticsInput> {
    listByEvent(eventId: string): Promise<ParticipantLogistics[]>;
    findByRegistration(registrationId: string): Promise<ParticipantLogistics | null>;
    /**
     * Atomic insert-or-update on `registrationId`. Only the supplied fields are
     * written, so the bus view can set boarding without clobbering the
     * admissioner's arrival stamp.
     */
    upsertState(input: UpsertParticipantLogisticsInput): Promise<ParticipantLogistics>;
}
interface ParticipantPaymentRepository extends GenericRepository<ParticipantPayment, UpsertParticipantPaymentInput> {
    listByEvent(eventId: string): Promise<ParticipantPayment[]>;
    findByRegistration(registrationId: string): Promise<ParticipantPayment | null>;
    /** Atomic insert-or-update on `registrationId`, supplied fields only. */
    upsertState(input: UpsertParticipantPaymentInput): Promise<ParticipantPayment>;
}

interface ScheduleRepository extends GenericRepository<Schedule, CreateScheduleInput> {
    findByEvent(eventId: string): Promise<Schedule | null>;
    /** The event's Schedule, created if it does not exist yet (atomic, race-free). */
    ensureForEvent(eventId: string): Promise<Schedule>;
}
interface ScheduleLocationRepository extends GenericRepository<ScheduleLocation, CreateScheduleLocationInput> {
    listBySchedule(scheduleId: string): Promise<ScheduleLocation[]>;
}
interface ScheduleEntryRepository extends GenericRepository<ScheduleEntry, CreateScheduleEntryInput> {
    listBySchedule(scheduleId: string): Promise<ScheduleEntry[]>;
    listByDate(scheduleId: string, date: string): Promise<ScheduleEntry[]>;
    countByLocation(locationId: string): Promise<number>;
}
interface ScheduleEntryOwnerRepository {
    listByEntries(entryIds: string[]): Promise<ScheduleEntryOwner[]>;
    /** Replaces the entry's owners with `owners`, in the given order. */
    replaceForEntry(entryId: string, owners: {
        subject: string;
        task: string;
    }[]): Promise<void>;
}
/** The history of an entry: one row per write. */
interface ScheduleEntryChangeRepository {
    record(input: CreateScheduleEntryChangeInput): Promise<void>;
    /** Oldest first. */
    listByEntry(entryId: string): Promise<ScheduleEntryChange[]>;
}

/** The Event team: one row per member of an event. */
interface EventTeamRepository {
    /** Oldest first. */
    listByEvent(eventId: string): Promise<EventTeamMember[]>;
    /** Adds the subjects not on the team yet; existing members are left alone. */
    add(eventId: string, subjects: string[], addedBy: string): Promise<void>;
    remove(eventId: string, subject: string): Promise<void>;
}

/** Work declarations: the kinds of declaration people sign. */
type WorkDeclarationRepository = GenericRepository<WorkDeclaration, CreateWorkDeclarationInput>;
/** Every signing of a Work declaration, history included. */
type WorkDeclarationSignatureRepository = GenericRepository<WorkDeclarationSignature, CreateWorkDeclarationSignatureInput>;

/**
 * The full set of repositories, all bound to the SAME transaction. A use case
 * that must write several rows atomically receives one of these (via
 * {@link UnitOfWork.run}) instead of individually-injected repositories.
 *
 * Every use case's own `Dependencies` shape is a structural subset of this, so
 * an existing use case can be called with a scope unchanged — the transaction
 * is an orchestration concern the use case need not know about.
 */
interface TransactionScope {
    eventTypeRepository: EventTypeRepository;
    eventRepository: EventRepository;
    categoryRepository: CategoryRepository;
    subcategoryRepository: SubcategoryRepository;
    categoryLabelRepository: CategoryLabelRepository;
    registrationRepository: RegistrationRepository;
    participationRepository: ParticipationRepository;
    participantRepository: ParticipantRepository;
    schoolRepository: SchoolRepository;
    scoreRepository: ScoreRepository;
    criterionRepository: CriterionRepository;
    phaseRepository: PhaseRepository;
    eventScoringConfigRepository: EventScoringConfigRepository;
    juryAssignmentRepository: JuryAssignmentRepository;
    participantGroupRepository: ParticipantGroupRepository;
    hotelRepository: HotelRepository;
    eventHotelRepository: EventHotelRepository;
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
    travelGroupRepository: TravelGroupRepository;
    travelGroupOverrideRepository: TravelGroupOverrideRepository;
    groupPlacementRepository: GroupPlacementRepository;
    placementRunRepository: PlacementRunRepository;
    busRepository: BusRepository;
    busAssignmentRepository: BusAssignmentRepository;
    transportOptionGroupRepository: TransportOptionGroupRepository;
    participantLogisticsRepository: ParticipantLogisticsRepository;
    participantPaymentRepository: ParticipantPaymentRepository;
    scheduleRepository: ScheduleRepository;
    scheduleLocationRepository: ScheduleLocationRepository;
    scheduleEntryRepository: ScheduleEntryRepository;
    scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
    scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
    eventTeamRepository: EventTeamRepository;
    workDeclarationRepository: WorkDeclarationRepository;
    workDeclarationSignatureRepository: WorkDeclarationSignatureRepository;
}
/**
 * Atomic unit of work. `run` executes `work` inside a single transaction with
 * a transaction-bound {@link TransactionScope}; everything commits together or
 * rolls back together (including on a thrown error). With
 * `isolationLevel: "serializable"` the work is also retried a few times on
 * serialization failures, so read-then-write invariants (e.g. an examiner cap)
 * hold under concurrency.
 */
interface UnitOfWork {
    run<T>(work: (scope: TransactionScope) => Promise<T>, options?: TransactionOptions): Promise<T>;
}

/** Append-only: there is deliberately no update or delete. */
interface AuditLogRepository {
    record(entry: CreateAuditEntryInput): Promise<AuditEntry>;
    list(filter: {
        eventId?: string;
        /** Only entries that belong to no event. */
        noEvent?: boolean;
        registrationId?: string;
        actorSubject?: string;
        /** `METHOD route` keys; an entry matches if it is any of them. */
        actions?: string[];
        /** Inclusive lower bound on `createdAt`. */
        from?: Date;
        /** Exclusive upper bound on `createdAt`. */
        to?: Date;
        /** Only entries with `seq` below this. */
        before?: number;
        limit: number;
    }): Promise<AuditEntry[]>;
    /** Every distinct actor in the trail (optionally of one event). */
    listActors(filter: {
        eventId?: string;
    }): Promise<Pick<AuditEntry, "actorSubject" | "actorKind">[]>;
}

interface RepositoryHost {
    getEventTypeRepository(databaseService: DatabaseService): EventTypeRepository;
    getEventRepository(databaseService: DatabaseService): EventRepository;
    getCategoryRepository(databaseService: DatabaseService): CategoryRepository;
    getSubcategoryRepository(databaseService: DatabaseService): SubcategoryRepository;
    getCategoryLabelRepository(databaseService: DatabaseService): CategoryLabelRepository;
    getRegistrationRepository(databaseService: DatabaseService): RegistrationRepository;
    getParticipationRepository(databaseService: DatabaseService): ParticipationRepository;
    getParticipantRepository(databaseService: DatabaseService): ParticipantRepository;
    getSchoolRepository(databaseService: DatabaseService): SchoolRepository;
    getScoreRepository(databaseService: DatabaseService): ScoreRepository;
    getCriterionRepository(databaseService: DatabaseService): CriterionRepository;
    getPhaseRepository(databaseService: DatabaseService): PhaseRepository;
    getEventScoringConfigRepository(databaseService: DatabaseService): EventScoringConfigRepository;
    getJuryAssignmentRepository(databaseService: DatabaseService): JuryAssignmentRepository;
    getParticipantGroupRepository(databaseService: DatabaseService): ParticipantGroupRepository;
    getHotelRepository(databaseService: DatabaseService): HotelRepository;
    getEventHotelRepository(databaseService: DatabaseService): EventHotelRepository;
    getRoomRepository(databaseService: DatabaseService): RoomRepository;
    getRoomAssignmentRepository(databaseService: DatabaseService): RoomAssignmentRepository;
    getTravelGroupRepository(databaseService: DatabaseService): TravelGroupRepository;
    getTravelGroupOverrideRepository(databaseService: DatabaseService): TravelGroupOverrideRepository;
    getGroupPlacementRepository(databaseService: DatabaseService): GroupPlacementRepository;
    getPlacementRunRepository(databaseService: DatabaseService): PlacementRunRepository;
    getBusRepository(databaseService: DatabaseService): BusRepository;
    getBusAssignmentRepository(databaseService: DatabaseService): BusAssignmentRepository;
    getTransportOptionGroupRepository(databaseService: DatabaseService): TransportOptionGroupRepository;
    getParticipantLogisticsRepository(databaseService: DatabaseService): ParticipantLogisticsRepository;
    getParticipantPaymentRepository(databaseService: DatabaseService): ParticipantPaymentRepository;
    getAuditLogRepository(databaseService: DatabaseService): AuditLogRepository;
    getScheduleRepository(databaseService: DatabaseService): ScheduleRepository;
    getScheduleLocationRepository(databaseService: DatabaseService): ScheduleLocationRepository;
    getScheduleEntryRepository(databaseService: DatabaseService): ScheduleEntryRepository;
    getScheduleEntryOwnerRepository(databaseService: DatabaseService): ScheduleEntryOwnerRepository;
    getScheduleEntryChangeRepository(databaseService: DatabaseService): ScheduleEntryChangeRepository;
    getEventTeamRepository(databaseService: DatabaseService): EventTeamRepository;
    getWorkDeclarationRepository(databaseService: DatabaseService): WorkDeclarationRepository;
    getWorkDeclarationSignatureRepository(databaseService: DatabaseService): WorkDeclarationSignatureRepository;
}

/**
 * Where "now" falls relative to an event's run (`startsAt`..`endsAt`,
 * inclusive). Jury scoring is only open while the event is `active`; an event
 * missing either date is never active.
 */
type ScoringWindowState = "active" | "not_started" | "ended";

/** Where a juror stands on a participant: nothing, a draft, or finished. */
type ScoringState = "todo" | "draft" | "finished";

type ColumnGroup = "identity" | "contact" | "academic" | "competition" | "preferences" | "guardian" | "billing" | "accommodation" | "logistics" | "status";

interface ServerDependencies {
    serviceHost: ServiceHost;
    repositoryHost: RepositoryHost;
    databaseService: DatabaseService;
    unitOfWork: UnitOfWork;
    loggerService: LoggerService;
    rateLimitService: RateLimitService;
    tokenVerifier: TokenVerifier;
    participantDirectory: ParticipantDirectory;
    eventTypeRepository: EventTypeRepository;
    eventRepository: EventRepository;
    categoryRepository: CategoryRepository;
    subcategoryRepository: SubcategoryRepository;
    categoryLabelRepository: CategoryLabelRepository;
    registrationRepository: RegistrationRepository;
    participationRepository: ParticipationRepository;
    participantRepository: ParticipantRepository;
    schoolRepository: SchoolRepository;
    scoreRepository: ScoreRepository;
    criterionRepository: CriterionRepository;
    phaseRepository: PhaseRepository;
    eventScoringConfigRepository: EventScoringConfigRepository;
    juryAssignmentRepository: JuryAssignmentRepository;
    participantGroupRepository: ParticipantGroupRepository;
    hotelRepository: HotelRepository;
    eventHotelRepository: EventHotelRepository;
    roomRepository: RoomRepository;
    roomAssignmentRepository: RoomAssignmentRepository;
    travelGroupRepository: TravelGroupRepository;
    travelGroupOverrideRepository: TravelGroupOverrideRepository;
    groupPlacementRepository: GroupPlacementRepository;
    placementRunRepository: PlacementRunRepository;
    busRepository: BusRepository;
    busAssignmentRepository: BusAssignmentRepository;
    transportOptionGroupRepository: TransportOptionGroupRepository;
    participantLogisticsRepository: ParticipantLogisticsRepository;
    participantPaymentRepository: ParticipantPaymentRepository;
    auditLogRepository: AuditLogRepository;
    scheduleRepository: ScheduleRepository;
    scheduleLocationRepository: ScheduleLocationRepository;
    scheduleEntryRepository: ScheduleEntryRepository;
    scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
    scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
    eventTeamRepository: EventTeamRepository;
    workDeclarationRepository: WorkDeclarationRepository;
    workDeclarationSignatureRepository: WorkDeclarationSignatureRepository;
    /** The stored Schedule per event, cleared by every Schedule write (see `app/schedule/snapshot.ts`). */
    scheduleCache: ScheduleCache;
    /** The current time; injectable so Schedule marks are testable. */
    clock: Clock;
    substitutionStrategy: SubstitutionStrategy;
    /** The recent scoring changes, for organizers' activity feed (process-local). */
    scoringActivityLog: ScoringActivityLog;
}

interface RequestContext {
    requestId: string;
    startedAt: number;
}
interface AppEnv {
    Variables: {
        requestContext: RequestContext;
        principal: Principal;
        /**
         * Set by a handler whose write turned out to be a no-op (e.g. an
         * auto-save with unchanged values) so the audit middleware skips it.
         */
        auditSkip?: boolean;
    };
}

/**
 * Builds the REST API sub-app as a single chained expression so its full route
 * schema is captured in the return type. That inferred type is exported as
 * {@link ApiType} and consumed by the frontend's Hono RPC client — chaining is
 * what lets the client stay in sync with the routes here at the type level.
 * (Global middleware is applied before the routes, exactly as at runtime.)
 */
declare function buildApiApp(dependencies: ServerDependencies): hono_hono_base.HonoBase<AppEnv, hono_types.BlankSchema | hono_types.MergeSchemaPath<{
    "/health": {
        $get: {
            input: {};
            output: {
                status: "UP";
                commit: string;
                compiledAt: string;
                source: string;
                startTime: string;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/invoice/company-details/:companyEik": {
        $get: {
            input: {
                param: {
                    companyEik: string;
                };
            };
            output: {
                eik: string;
                name: string | null;
                address: string | null;
                mol: string | null;
                vat: string | null;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        } | {
            input: {
                param: {
                    companyEik: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/me": {
        $get: {
            input: {};
            output: {
                principal: {
                    type: PrincipalType;
                    subject: string;
                    scopes: string[];
                    clientId?: string | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/registrations": {
        $get: {
            input: {};
            output: {
                registrations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                    attended: boolean;
                    additionalCategories: {
                        id: string;
                        name: string;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/profile": {
        $get: {
            input: {};
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {};
            output: {
                profile: {
                    id: string;
                    username: string | null;
                    email: string | null;
                    phone: string | null;
                    name: string | null;
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    birthdate: string | null;
                    gender: string | null;
                    githubUsername: string | null;
                    discordId: string | null;
                    avatar: string | null;
                    customData: {
                        [x: string]: hono_utils_types.JSONValue;
                    };
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/profile": {
        $patch: {
            input: {
                json: {
                    givenName?: string | undefined;
                    middleName?: string | undefined;
                    familyName?: string | undefined;
                    birthdate?: string | undefined;
                    gender?: "male" | "female" | undefined;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        } | {
            input: {
                json: {
                    givenName?: string | undefined;
                    middleName?: string | undefined;
                    familyName?: string | undefined;
                    birthdate?: string | undefined;
                    gender?: "male" | "female" | undefined;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        };
    };
} & {
    "/me/teacher-subject": {
        $put: {
            input: {
                json: {
                    teacherSubject: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        } | {
            input: {
                json: {
                    teacherSubject: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        };
    };
} & {
    "/me/participant-code": {
        $get: {
            input: {};
            output: {
                participantCode: string | null;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/account/linking": {
        $get: {
            input: {};
            output: {
                linking: {
                    available: boolean;
                    connectors: {
                        id: string;
                        target: string;
                        name: string;
                        logo: string;
                        logoDark?: string | undefined;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/event-types": {
        $get: {
            input: {};
            output: {
                eventTypes: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types": {
        $post: {
            input: {
                json: {
                    name: string;
                };
            };
            output: {
                eventType: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/event-types/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                eventType: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/event-types/:typeId/categories": {
        $get: {
            input: {
                param: {
                    typeId: string;
                };
            };
            output: {
                categories: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId: string | null;
                    }[];
                    labels: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/event-types/:typeId/categories": {
        $post: {
            input: {
                json: {
                    name: string;
                    additionalOnly?: boolean | undefined;
                    hiddenFromPublic?: boolean | undefined;
                    allowedRoles?: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null | undefined;
                    requiresCategoryId?: string | null | undefined;
                    labels?: {
                        name: string;
                        id?: string | undefined;
                    }[] | undefined;
                };
            } & {
                param: {
                    typeId: string;
                };
            };
            output: {
                category: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId: string | null;
                    }[];
                    labels: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events": {
        $get: {
            input: {};
            output: {
                events: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:id": {
        $get: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                query: {
                    scope?: "own" | undefined;
                };
            };
            output: {
                categories: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId: string | null;
                    }[];
                    labels: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/admin/events": {
        $get: {
            input: {};
            output: {
                events: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events": {
        $post: {
            input: {
                json: {
                    name: string;
                    shortName: string;
                    slug: string;
                    startsAt: unknown;
                    endsAt: unknown;
                    eventTypeId?: string | null | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                    copyHotelsFromEventId?: string | null | undefined;
                    copyScoringFromEventId?: string | null | undefined;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 403;
        } | {
            input: {
                json: {
                    name: string;
                    shortName: string;
                    slug: string;
                    startsAt: unknown;
                    endsAt: unknown;
                    eventTypeId?: string | null | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                    copyHotelsFromEventId?: string | null | undefined;
                    copyScoringFromEventId?: string | null | undefined;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:id": {
        $patch: {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    name?: string | undefined;
                    shortName?: string | undefined;
                    slug?: string | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    startsAt?: unknown;
                    endsAt?: unknown;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    name?: string | undefined;
                    shortName?: string | undefined;
                    slug?: string | undefined;
                    status?: "draft" | "open" | "closed" | undefined;
                    startsAt?: unknown;
                    endsAt?: unknown;
                    registrationOpensAt?: unknown;
                    registrationClosesAt?: unknown;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    confirmationName: string;
                    deletionReason: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/categories": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    name: string;
                    additionalOnly?: boolean | undefined;
                    hiddenFromPublic?: boolean | undefined;
                    allowedRoles?: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null | undefined;
                    requiresCategoryId?: string | null | undefined;
                    labels?: {
                        name: string;
                        id?: string | undefined;
                    }[] | undefined;
                };
            };
            output: {
                category: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId: string | null;
                    }[];
                    labels: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:idOrSlug/statistics": {
        $get: {
            input: {
                param: {
                    idOrSlug: string;
                };
            };
            output: {
                statistics: {
                    event: {
                        name: string;
                        slug: string;
                    };
                    summary: {
                        totalParticipants: number;
                        schoolCount: number;
                        settlementCount: number;
                    };
                    byRole: {
                        role: ParticipationRole;
                        count: number;
                    }[];
                    bySettlement: {
                        settlement: string;
                        count: number;
                    }[];
                    categories: {
                        name: string;
                        total: number;
                        gradeGroups: {
                            name: string;
                            count: number;
                        }[];
                    }[];
                    participants: {
                        givenName: string | null;
                        middleName: string | null;
                        familyName: string | null;
                        settlement: string | null;
                        grade: number | null;
                        category: string | null;
                        isConfirmed: boolean;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:idOrSlug/confirmed-count": {
        $get: {
            input: {
                param: {
                    idOrSlug: string;
                };
            };
            output: {
                confirmedCount: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/transport-options": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                transportOptions: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    transportationType: "organized_sofia" | "organized_plovdiv";
                    label: string;
                    required: boolean;
                    sortOrder: number;
                    choices: string[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/transport-options": {
        $post: {
            input: {
                json: {
                    transportationType: "organized_sofia" | "organized_plovdiv";
                    label: string;
                    choices: string[];
                    sortOrder?: number | undefined;
                    required?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                transportOption: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    transportationType: "organized_sofia" | "organized_plovdiv";
                    label: string;
                    required: boolean;
                    sortOrder: number;
                    choices: string[];
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/transport-options/:groupId": {
        $patch: {
            input: {
                json: {
                    sortOrder?: number | undefined;
                    transportationType?: "organized_sofia" | "organized_plovdiv" | undefined;
                    label?: string | undefined;
                    choices?: string[] | undefined;
                    required?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    groupId: string;
                };
            };
            output: {
                transportOption: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    transportationType: "organized_sofia" | "organized_plovdiv";
                    label: string;
                    required: boolean;
                    sortOrder: number;
                    choices: string[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/transport-options/:groupId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                } & {
                    groupId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/categories/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    criteria?: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId?: string | null | undefined;
                    }[] | undefined;
                    additionalOnly?: boolean | undefined;
                    hiddenFromPublic?: boolean | undefined;
                    allowedRoles?: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null | undefined;
                    requiresCategoryId?: string | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                    criteria?: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId?: string | null | undefined;
                    }[] | undefined;
                    additionalOnly?: boolean | undefined;
                    hiddenFromPublic?: boolean | undefined;
                    allowedRoles?: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null | undefined;
                    requiresCategoryId?: string | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                category: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId: string | null;
                    }[];
                    labels: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/categories/:id/labels": {
        $put: {
            input: {
                json: {
                    labels: {
                        name: string;
                        id?: string | undefined;
                    }[];
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    labels: {
                        name: string;
                        id?: string | undefined;
                    }[];
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                labels: {
                    id: string;
                    name: string;
                    sortOrder: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/categories/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/categories/:categoryId/subcategories": {
        $get: {
            input: {
                param: {
                    categoryId: string;
                };
            };
            output: {
                subcategories: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/categories/:categoryId/subcategories": {
        $post: {
            input: {
                json: {
                    name: string;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    categoryId: string;
                };
            };
            output: {
                subcategory: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/subcategories/:id": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    name?: string | undefined;
                    minGrade?: number | null | undefined;
                    maxGrade?: number | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                subcategory: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    categoryId: string;
                    name: string;
                    minGrade: number | null;
                    maxGrade: number | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/subcategories/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/registrations": {
        $post: {
            input: {
                json: {
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    region: string;
                    settlement: string;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl";
                    tshirtGender: "male" | "female";
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    accommodationType: "personal" | "organized";
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                json: {
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    region: string;
                    settlement: string;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl";
                    tshirtGender: "male" | "female";
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    accommodationType: "personal" | "organized";
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    attended: false;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/registrations/me": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                    attended: boolean;
                    additionalCategories: {
                        id: string;
                        name: string;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registrations/me": {
        $patch: {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    tshirtGender?: "male" | "female" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    tshirtGender?: "male" | "female" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    tshirtGender?: "male" | "female" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                    attended: boolean;
                    additionalCategories: {
                        id: string;
                        name: string;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registrations/me/cancel": {
        $post: {
            input: {
                json: {
                    reason: string;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    reason: string;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                    attended: boolean;
                    additionalCategories: {
                        id: string;
                        name: string;
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id": {
        $get: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id/cancel": {
        $post: {
            input: {
                json: {
                    reason?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    reason?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id": {
        $patch: {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    tshirtGender?: "male" | "female" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                    removeParticipationIds?: string[] | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participationRole?: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver" | undefined;
                    categoryId?: string | null | undefined;
                    subcategoryId?: string | null | undefined;
                    categoryLabelId?: string | null | undefined;
                    grade?: number | null | undefined;
                    schoolId?: string | null | undefined;
                    region?: string | null | undefined;
                    settlement?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                    tshirtGender?: "male" | "female" | null | undefined;
                    guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                    parentName?: string | null | undefined;
                    parentPhoneNumber?: string | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                    guardianSubject?: string | null | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                    transportationOptions?: Record<string, string> | null | undefined;
                    accommodationType?: "personal" | "organized" | null | undefined;
                    payment?: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null | undefined;
                    removeParticipationIds?: string[] | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id/status": {
        $patch: {
            input: {
                json: {
                    status: "confirmed" | "waitlisted";
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    status: "confirmed" | "waitlisted";
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id/profile": {
        $patch: {
            input: {
                json: {
                    givenName?: string | undefined;
                    middleName?: string | undefined;
                    familyName?: string | undefined;
                    birthdate?: string | undefined;
                    gender?: "male" | "female" | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        } | {
            input: {
                json: {
                    givenName?: string | undefined;
                    middleName?: string | undefined;
                    familyName?: string | undefined;
                    birthdate?: string | undefined;
                    gender?: "male" | "female" | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        };
    };
} & {
    "/events/:eventId/registrations": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                registrations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants": {
        $get: {
            input: {
                query: {
                    includeCancelled?: "true" | "false" | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                groups: ("personal" | "accommodation" | "basics" | "travel" | "certificates" | "turnIn" | "admin")[];
                participants: {
                    id: string;
                    basics: {
                        code: string;
                        name: string | null;
                        givenName: string | null;
                        middleName: string | null;
                        familyName: string | null;
                        shortName: string | null;
                        participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                        school: {
                            id: string;
                            name: string;
                            settlement: string;
                        } | null;
                        settlement: string | null;
                        grade: number | null;
                        categoryId: string | null;
                        subcategoryId: string | null;
                        additionalCategories: {
                            participationId: string;
                            categoryId: string;
                            name: string;
                        }[];
                        status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    };
                    travel?: {
                        phone: string | null;
                        guardian: {
                            subject: string;
                            name: string | null;
                        } | null;
                        transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                        transportationOptions: {
                            [x: string]: string;
                        } | null;
                        hotel: {
                            eventHotelId: string;
                            hotelId: string;
                            name: string;
                        } | null;
                        bus: {
                            id: string;
                            name: string;
                        } | null;
                        travelGroup: {
                            id: string;
                            name: string;
                        } | null;
                        boardedAt: string | null;
                        willAttend: boolean;
                        logisticsCallStatus: "not_called" | "call_again" | "called";
                        transportStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                        incomplete: boolean;
                        cancellationReason?: string | null | undefined;
                    } | undefined;
                    accommodation?: {
                        accommodationType: "personal" | "organized" | null;
                        travelGroup: {
                            id: string;
                            name: string;
                            manual: boolean;
                            note: string | null;
                        } | null;
                        room: {
                            id: string;
                            label: string;
                        } | null;
                        accommodationStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                        willAttend: boolean;
                        callStatus: "not_called" | "call_again" | "called";
                        note: string | null;
                        arrivedAt: string | null;
                        badgeIssuedAt: string | null;
                        arrivalStatus: "not_boarded" | "boarded" | "arrived" | "not_coming";
                        cancellationReason?: string | null | undefined;
                    } | undefined;
                    personal?: {
                        email: string | null;
                        username: string | null;
                        birthdate: string | null;
                        gender: string | null;
                        diet: "omnivore" | "no_pork" | "vegetarian" | null;
                        tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                        tshirtGender: "male" | "female" | null;
                        guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                        guardianName: string | null;
                        guardianPhoneNumber: string | null;
                        guardianPhone: string | null;
                        payment: {
                            all?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            accommodation?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            transport?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                        } | null;
                        region: string | null;
                        parentName: string | null;
                        parentPhoneNumber: string | null;
                        teacherSubject: string | null;
                    } | undefined;
                    certificates?: {
                        certificateWritten: boolean;
                        rank: number | null;
                        laureate: boolean;
                        participations: {
                            id: string;
                            isMain: boolean;
                            categoryId: string | null;
                            subcategoryId: string | null;
                            certificateWritten: boolean;
                            rank: number | null;
                            laureate: boolean;
                            categoryName?: string | null | undefined;
                        }[];
                        attended: boolean;
                        teamOrJury: boolean;
                    } | undefined;
                    turnIn?: {
                        turnedInAt: string | null;
                        attended: boolean;
                        willAttend: boolean;
                        participantGroup: {
                            id: string;
                            name: string;
                        } | null;
                        participations: {
                            id: string;
                            isMain: boolean;
                            categoryId: string | null;
                            subcategoryId: string | null;
                            participantGroup: {
                                id: string;
                                name: string;
                            } | null;
                            categoryLabelName: string | null;
                            turnedInAt: string | null;
                        }[];
                    } | undefined;
                    admin?: {
                        logtoSubject: string;
                        attended: boolean;
                        participantGroupId: string | null;
                        categoryLabelId: string | null;
                        cancellationReason: string | null;
                        cancelledAt: string | null;
                        cancelledBySubject: string | null;
                        cancelledByName: string | null;
                        createdAt: string;
                        updatedAt: string;
                    } | undefined;
                }[];
                historicalSubstitutions?: {
                    id: string;
                    basics: {
                        code: string;
                        name: string | null;
                        givenName: string | null;
                        middleName: string | null;
                        familyName: string | null;
                        shortName: string | null;
                        participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                        school: {
                            id: string;
                            name: string;
                            settlement: string;
                        } | null;
                        settlement: string | null;
                        grade: number | null;
                        categoryId: string | null;
                        subcategoryId: string | null;
                        additionalCategories: {
                            participationId: string;
                            categoryId: string;
                            name: string;
                        }[];
                        status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    };
                    travel?: {
                        phone: string | null;
                        guardian: {
                            subject: string;
                            name: string | null;
                        } | null;
                        transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                        transportationOptions: {
                            [x: string]: string;
                        } | null;
                        hotel: {
                            eventHotelId: string;
                            hotelId: string;
                            name: string;
                        } | null;
                        bus: {
                            id: string;
                            name: string;
                        } | null;
                        travelGroup: {
                            id: string;
                            name: string;
                        } | null;
                        boardedAt: string | null;
                        willAttend: boolean;
                        logisticsCallStatus: "not_called" | "call_again" | "called";
                        transportStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                        incomplete: boolean;
                        cancellationReason?: string | null | undefined;
                    } | undefined;
                    accommodation?: {
                        accommodationType: "personal" | "organized" | null;
                        travelGroup: {
                            id: string;
                            name: string;
                            manual: boolean;
                            note: string | null;
                        } | null;
                        room: {
                            id: string;
                            label: string;
                        } | null;
                        accommodationStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                        willAttend: boolean;
                        callStatus: "not_called" | "call_again" | "called";
                        note: string | null;
                        arrivedAt: string | null;
                        badgeIssuedAt: string | null;
                        arrivalStatus: "not_boarded" | "boarded" | "arrived" | "not_coming";
                        cancellationReason?: string | null | undefined;
                    } | undefined;
                    personal?: {
                        email: string | null;
                        username: string | null;
                        birthdate: string | null;
                        gender: string | null;
                        diet: "omnivore" | "no_pork" | "vegetarian" | null;
                        tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                        tshirtGender: "male" | "female" | null;
                        guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                        guardianName: string | null;
                        guardianPhoneNumber: string | null;
                        guardianPhone: string | null;
                        payment: {
                            all?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            accommodation?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            transport?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                        } | null;
                        region: string | null;
                        parentName: string | null;
                        parentPhoneNumber: string | null;
                        teacherSubject: string | null;
                    } | undefined;
                    certificates?: {
                        certificateWritten: boolean;
                        rank: number | null;
                        laureate: boolean;
                        participations: {
                            id: string;
                            isMain: boolean;
                            categoryId: string | null;
                            subcategoryId: string | null;
                            certificateWritten: boolean;
                            rank: number | null;
                            laureate: boolean;
                            categoryName?: string | null | undefined;
                        }[];
                        attended: boolean;
                        teamOrJury: boolean;
                    } | undefined;
                    turnIn?: {
                        turnedInAt: string | null;
                        attended: boolean;
                        willAttend: boolean;
                        participantGroup: {
                            id: string;
                            name: string;
                        } | null;
                        participations: {
                            id: string;
                            isMain: boolean;
                            categoryId: string | null;
                            subcategoryId: string | null;
                            participantGroup: {
                                id: string;
                                name: string;
                            } | null;
                            categoryLabelName: string | null;
                            turnedInAt: string | null;
                        }[];
                    } | undefined;
                    admin?: {
                        logtoSubject: string;
                        attended: boolean;
                        participantGroupId: string | null;
                        categoryLabelId: string | null;
                        cancellationReason: string | null;
                        cancelledAt: string | null;
                        cancelledBySubject: string | null;
                        cancelledByName: string | null;
                        createdAt: string;
                        updatedAt: string;
                    } | undefined;
                }[] | undefined;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/export/participants/schema": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                schema: {
                    columns: {
                        id: string;
                        label: string;
                        group: ColumnGroup;
                        groupLabel: string;
                        defaultSelected: boolean;
                    }[];
                    presets: {
                        id: string;
                        name: string;
                        description: string;
                        columns: string[];
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/export/participants": {
        $post: {
            input: {
                json: {
                    columns?: string[] | undefined;
                    filters?: {
                        roles?: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | undefined;
                        status?: ("confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin")[] | undefined;
                        attended?: boolean | undefined;
                        categoryId?: string | undefined;
                        subcategoryId?: string | undefined;
                    } | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {};
            outputFormat: "body";
            status: 200;
        };
    };
} & {
    "/events/:eventId/export/participant-table": {
        $post: {
            input: {
                json: {
                    columns: {
                        label: string;
                        summable: boolean;
                    }[];
                    lines: ({
                        kind: "group";
                        depth: number;
                        label: string;
                        count: number;
                        sums: (number | null)[];
                    } | {
                        kind: "row";
                        depth: number;
                        cells: (string | number)[];
                    })[];
                    total: {
                        count: number;
                        sums: (number | null)[];
                    };
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {};
            outputFormat: "body";
            status: 200;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/additional-categories/changes": {
        $get: {
            input: {
                query: {
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                changes: {
                    registrationId: string;
                    active: boolean;
                    categoryId: string | null;
                    additionalCategories: {
                        participationId: string;
                        categoryId: string;
                        name: string;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/participations": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                participations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    isMain: boolean;
                    categoryId: string | null;
                    subcategoryId: string | null;
                    participantGroupId: string | null;
                    categoryLabelId: string | null;
                    turnedInAt: string | null;
                    turnedInBySubject: string | null;
                    certificateWritten: boolean;
                    categoryName: string | null;
                    subcategoryName: string | null;
                }[];
                offeredCategories: {
                    id: string;
                    name: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/participations": {
        $post: {
            input: {
                json: {
                    categoryId: string;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                participation: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    isMain: boolean;
                    categoryId: string | null;
                    subcategoryId: string | null;
                    participantGroupId: string | null;
                    categoryLabelId: string | null;
                    turnedInAt: string | null;
                    turnedInBySubject: string | null;
                    certificateWritten: boolean;
                    categoryName: string | null;
                    subcategoryName: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/participations/:participationId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                } & {
                    participationId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/schools/cities": {
        $get: {
            input: {};
            output: {
                cities: {
                    settlement: string;
                    region: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/schools/types": {
        $get: {
            input: {};
            output: {
                types: string[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/schools": {
        $get: {
            input: {
                query: {
                    region?: string | undefined;
                    city?: string | undefined;
                    type?: string | undefined;
                    search?: string | undefined;
                    status?: "all" | "active" | "temporarily_inactive" | "inactive" | undefined;
                    includeId?: string | undefined;
                };
            };
            output: {
                schools: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    instid: number | null;
                    eik: string | null;
                    fullName: string;
                    shortName: string | null;
                    region: string;
                    settlement: string;
                    ownership: "municipal" | "state" | "private" | "spiritual" | "international_contract";
                    operationStatus: "active" | "temporarily_inactive" | "inactive";
                    type: string;
                    registeredAddress: string | null;
                    activityAddress: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/schools": {
        $post: {
            input: {
                json: {
                    instid: number;
                    fullName: string;
                    region: string;
                    settlement: string;
                    ownership: "municipal" | "state" | "private" | "spiritual" | "international_contract";
                    type: string;
                    eik?: string | null | undefined;
                    shortName?: string | null | undefined;
                    operationStatus?: "active" | "temporarily_inactive" | "inactive" | undefined;
                    registeredAddress?: string | null | undefined;
                    activityAddress?: string | null | undefined;
                };
            };
            output: {
                school: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    instid: number | null;
                    eik: string | null;
                    fullName: string;
                    shortName: string | null;
                    region: string;
                    settlement: string;
                    ownership: "municipal" | "state" | "private" | "spiritual" | "international_contract";
                    operationStatus: "active" | "temporarily_inactive" | "inactive";
                    type: string;
                    registeredAddress: string | null;
                    activityAddress: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/schools/:id": {
        $patch: {
            input: {
                json: {
                    instid?: number | undefined;
                    eik?: string | null | undefined;
                    fullName?: string | undefined;
                    shortName?: string | null | undefined;
                    region?: string | undefined;
                    settlement?: string | undefined;
                    ownership?: "municipal" | "state" | "private" | "spiritual" | "international_contract" | undefined;
                    operationStatus?: "active" | "temporarily_inactive" | "inactive" | undefined;
                    type?: string | undefined;
                    registeredAddress?: string | null | undefined;
                    activityAddress?: string | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    instid?: number | undefined;
                    eik?: string | null | undefined;
                    fullName?: string | undefined;
                    shortName?: string | null | undefined;
                    region?: string | undefined;
                    settlement?: string | undefined;
                    ownership?: "municipal" | "state" | "private" | "spiritual" | "international_contract" | undefined;
                    operationStatus?: "active" | "temporarily_inactive" | "inactive" | undefined;
                    type?: string | undefined;
                    registeredAddress?: string | null | undefined;
                    activityAddress?: string | null | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                school: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    instid: number | null;
                    eik: string | null;
                    fullName: string;
                    shortName: string | null;
                    region: string;
                    settlement: string;
                    ownership: "municipal" | "state" | "private" | "spiritual" | "international_contract";
                    operationStatus: "active" | "temporarily_inactive" | "inactive";
                    type: string;
                    registeredAddress: string | null;
                    activityAddress: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/scoring/overview": {
        $get: {
            input: {
                query: {
                    eventId: string;
                };
            };
            output: {
                window: ScoringWindowState;
                event: {
                    id: string;
                    name: string;
                    shortName: string;
                    startsAt: string | null;
                    endsAt: string | null;
                    currentPhaseName: string | null;
                };
                isAdmin: boolean;
                scopes: {
                    categoryId: string;
                    categoryName: string;
                    subcategoryId: string | null;
                    subcategoryName: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scoring-board": {
        $get: {
            input: {
                query: {
                    categoryId: string;
                    subcategoryId?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                scope: {
                    categoryId: string;
                    categoryName: string;
                    subcategoryId: string | null;
                    subcategoryName: string | null;
                    eventId: string;
                };
                isGroup: boolean;
                isAdmin: boolean;
                seesAll: boolean;
                window: ScoringWindowState;
                canScore: boolean;
                jurorRoleMissing: boolean;
                criteria: {
                    id: string;
                    name: string;
                    maxPoints: number;
                }[];
                hasAutomatic: boolean;
                topNRestricted: boolean;
                currentPhaseName: string | null;
                lockedCriterionIds: string[];
                lockedCriteria: {
                    id: string;
                    phaseName: string | null;
                    upcoming: boolean;
                }[];
                participants: {
                    registrationId: string;
                    code: string;
                    name: string | null;
                    subcategoryId: string | null;
                    subcategoryName: string | null;
                    categoryLabelName: string | null;
                    turnedIn: boolean;
                    turnedInAt: string | null;
                    attended: boolean;
                    willAttend: boolean;
                    pointStep: number;
                    criterionIds: string[];
                    myScores: {
                        [x: string]: number;
                    } | null;
                    myTotal: number | null;
                    myState: ScoringState | null;
                    criteriaAverages: {
                        [x: string]: number;
                    } | null;
                    juryTotal: number;
                    externalTotal: number;
                    total: number;
                    finishedJurors: number;
                    maxExaminers: number;
                    capacityReached: boolean;
                    jurors: {
                        subject: string;
                        name: string | null;
                        state: ScoringState;
                        scores: {
                            [x: string]: number;
                        };
                        total: number | null;
                    }[] | null;
                    group: {
                        id: string;
                        name: string;
                        members: {
                            registrationId: string;
                            code: string;
                            name: string | null;
                            subcategoryName: string | null;
                            categoryLabelName: string | null;
                            attended: boolean;
                            willAttend: boolean;
                        }[];
                    } | null;
                    scoringBlocked: "no_group" | "member_not_coming" | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scoring-board/changes": {
        $get: {
            input: {
                query: {
                    categoryId: string;
                    subcategoryId?: string | undefined;
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                changes: {
                    registrationId: string;
                    code: string;
                    name: string | null;
                    subcategoryId: string | null;
                    subcategoryName: string | null;
                    categoryLabelName: string | null;
                    turnedIn: boolean;
                    turnedInAt: string | null;
                    attended: boolean;
                    willAttend: boolean;
                    pointStep: number;
                    criterionIds: string[];
                    myScores: {
                        [x: string]: number;
                    } | null;
                    myTotal: number | null;
                    myState: ScoringState | null;
                    criteriaAverages: {
                        [x: string]: number;
                    } | null;
                    juryTotal: number;
                    externalTotal: number;
                    total: number;
                    finishedJurors: number;
                    maxExaminers: number;
                    capacityReached: boolean;
                    jurors: {
                        subject: string;
                        name: string | null;
                        state: ScoringState;
                        scores: {
                            [x: string]: number;
                        };
                        total: number | null;
                    }[] | null;
                    group: {
                        id: string;
                        name: string;
                        members: {
                            registrationId: string;
                            code: string;
                            name: string | null;
                            subcategoryName: string | null;
                            categoryLabelName: string | null;
                            attended: boolean;
                            willAttend: boolean;
                        }[];
                    } | null;
                    scoringBlocked: "no_group" | "member_not_coming" | null;
                }[];
                removed: string[];
                activity: {
                    id: number;
                    registrationId: string;
                    code: string;
                    kind: ScoringChangeKind;
                    actorSubject: string;
                    actorName: string | null;
                    jurySubject: string | null;
                    juryName: string | null;
                    at: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scores/jurors/:jurySubject": {
        $put: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        value: number;
                    }[];
                };
            } & {
                param: {
                    registrationId: string;
                } & {
                    jurySubject: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scoring": {
        $get: {
            input: {
                query: {
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                criteria: {
                    id: string;
                    name: string;
                    maxPoints: number;
                }[];
                lockedCriteria: {
                    id: string;
                    name: string;
                    maxPoints: number;
                    phaseName: string;
                    upcoming: boolean;
                    value: number | null;
                }[];
                pointStep: number;
                maxExaminers: number;
                myScores: {
                    criterionId: string;
                    value: number;
                    isFinished: boolean;
                }[];
                finishedByMe: boolean;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/my-scores": {
        $get: {
            input: {
                query: {
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/my-scores": {
        $put: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        value: number;
                    }[];
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scores": {
        $post: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        value: number;
                    }[];
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:registrationId/scores/finish": {
        $post: {
            input: {
                query: {
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                scores: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    registrationId: string;
                    criterionId: string;
                    jurySubject: string;
                    value: number;
                    isFinished: boolean;
                    source: "jury" | "automatic" | "moodle";
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/judges": {
        $get: {
            input: {};
            output: {
                judges: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    username: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/judges": {
        $post: {
            input: {
                json: {
                    givenName: string;
                    familyName: string;
                    email: string;
                    phone: string;
                };
            };
            output: {
                credentials: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    password: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/judges/import/preview": {
        $post: {
            input: {
                json: {
                    rows: {
                        givenName?: string | undefined;
                        familyName?: string | undefined;
                        email?: string | undefined;
                        phone?: string | undefined;
                    }[];
                };
            };
            output: {
                rows: ({
                    status: "new";
                    account: {
                        givenName: string;
                        familyName: string;
                        email: string;
                        phone: string;
                    };
                } | {
                    status: "existing";
                    account: {
                        subject: string;
                        name: string | null;
                        email: string | null;
                        phone: string | null;
                    };
                    isJuror: boolean;
                } | {
                    status: "error";
                    message: string;
                })[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/judges/import": {
        $post: {
            input: {
                json: {
                    create: {
                        givenName: string;
                        familyName: string;
                        email: string;
                        phone: string;
                    }[];
                    existing: string[];
                };
            };
            output: {
                result: {
                    created: {
                        subject: string;
                        name: string | null;
                        email: string | null;
                        phone: string | null;
                        password: string;
                    }[];
                    existing: {
                        subject: string;
                        name: string | null;
                        email: string | null;
                        phone: string | null;
                    }[];
                    failed: {
                        who: string;
                        message: string;
                    }[];
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/phases": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                phases: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                    topNOnly: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/phases": {
        $post: {
            input: {
                json: {
                    name: string;
                    slug: string;
                    order?: number | undefined;
                    topNOnly?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                phase: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                    topNOnly: boolean;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/phases/:id": {
        $patch: {
            input: {
                json: {
                    slug?: string | undefined;
                    name?: string | undefined;
                    order?: number | undefined;
                    topNOnly?: boolean | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    slug?: string | undefined;
                    name?: string | undefined;
                    order?: number | undefined;
                    topNOnly?: boolean | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                phase: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    slug: string;
                    name: string;
                    order: number;
                    topNOnly: boolean;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/phases/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/current-phase": {
        $put: {
            input: {
                json: {
                    phaseId: string | null;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    phaseId: string | null;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                event: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string;
                    slug: string;
                    eventTypeId: string | null;
                    status: "draft" | "open" | "closed";
                    startsAt: string | null;
                    endsAt: string | null;
                    registrationOpensAt: string | null;
                    registrationClosesAt: string | null;
                    currentPhaseId: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/criteria": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string | null;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/criteria": {
        $post: {
            input: {
                json: {
                    name: string;
                    categoryId: string;
                    maxPoints: number;
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                criterion: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string | null;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/criteria/:id": {
        $patch: {
            input: {
                json: {
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    name?: string | undefined;
                    maxPoints?: number | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    subcategoryId?: string | null | undefined;
                    phaseId?: string | null | undefined;
                    name?: string | undefined;
                    maxPoints?: number | undefined;
                    isAutomatic?: boolean | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                criterion: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string | null;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/criteria/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/criteria": {
        $put: {
            input: {
                json: {
                    criteria: {
                        label: string;
                        maxPoints: number;
                        computed: boolean;
                        phaseId?: string | null | undefined;
                    }[];
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                criteria: {
                    label: string;
                    maxPoints: number;
                    computed: boolean;
                    phaseId: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scoring-config": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                configs: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    pointStep: number;
                    maxExaminers: number;
                    topN: number | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scoring-config": {
        $put: {
            input: {
                json: {
                    categoryId: string;
                    subcategoryId?: string | null | undefined;
                    pointStep?: number | undefined;
                    maxExaminers?: number | undefined;
                    topN?: number | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                config: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    pointStep: number;
                    maxExaminers: number;
                    topN: number | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/jury": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                assignments: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    jurySubject: string;
                }[];
                jurors: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    username: string | null;
                    isJuror: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/jury/assignments": {
        $post: {
            input: {
                json: {
                    assignments: {
                        categoryId: string;
                        jurySubject: string;
                        subcategoryId?: string | null | undefined;
                        phaseId?: string | null | undefined;
                    }[];
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                assignments: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    jurySubject: string;
                }[];
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/jury/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/scoring/copy-from/:sourceEventId": {
        $post: {
            input: {
                param: {
                    eventId: string;
                } & {
                    sourceEventId: string;
                };
            };
            output: {
                copied: {
                    phases: number;
                    criteria: number;
                    configs: number;
                    skippedCategories: string[];
                    skippedRequirements: string[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/grouping": {
        $put: {
            input: {
                json: {
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                category: {
                    eventTypeId: string | null;
                    eventId: string | null;
                    name: string;
                    slug: string;
                    isGroup: boolean;
                    maxGroupSize: number | null;
                    groupFormingDeadline: string | null;
                    additionalOnly: boolean;
                    hiddenFromPublic: boolean;
                    allowedRoles: ("student" | "teacher" | "director" | "parent" | "chaperone" | "driver")[] | null;
                    requiresCategoryId: string | null;
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/participant-groups": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                groups: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    externalId: string | null;
                    name: string;
                    source: "git_gate" | "excel" | "manual";
                    registrationIds: string[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/participant-groups": {
        $post: {
            input: {
                json: {
                    name: string;
                    source?: "git_gate" | "excel" | "manual" | undefined;
                    externalId?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                group: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    categoryId: string;
                    externalId: string | null;
                    name: string;
                    source: "git_gate" | "excel" | "manual";
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/participant-groups/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/registrations/:registrationId/participant-group": {
        $patch: {
            input: {
                json: {
                    participantGroupId: string | null;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    participantGroupId: string | null;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    registrationId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/categories/:categoryId/results": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                scope: {
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                };
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string | null;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
                results: {
                    participants: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    ranking: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    topNRegistrationIds: string[];
                };
                registrations: {
                    id: string;
                    code: string;
                }[];
                groups: {
                    id: string;
                    name: string;
                    registrationIds: string[];
                    awaitingFix: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/subcategories/:subcategoryId/results": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    subcategoryId: string;
                };
            };
            output: {
                scope: {
                    eventId: string;
                    categoryId: string;
                    subcategoryId: string | null;
                };
                criteria: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string | null;
                    categoryId: string;
                    subcategoryId: string | null;
                    phaseId: string | null;
                    name: string;
                    maxPoints: number;
                    isAutomatic: boolean;
                    position: number;
                }[];
                results: {
                    participants: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    ranking: {
                        registrationId: string;
                        criteriaAverages: {
                            [x: string]: number;
                        };
                        phaseTotals: {
                            [x: string]: number;
                        };
                        juryTotal: number;
                        externalTotal: number;
                        total: number;
                        eligibleJuryCount: number;
                        status: ResultStatus;
                        rank: number | null;
                    }[];
                    topNRegistrationIds: string[];
                };
                registrations: {
                    id: string;
                    code: string;
                }[];
                groups: {
                    id: string;
                    name: string;
                    registrationIds: string[];
                    awaitingFix: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/scores/ingest": {
        $post: {
            input: {
                json: {
                    scores: {
                        criterionId: string;
                        registrationId?: string | undefined;
                        participantGroupExternalId?: string | undefined;
                        value?: number | undefined;
                        percentage?: number | undefined;
                    }[];
                    source?: "automatic" | "moodle" | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                written: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scores/import/preview": {
        $post: {
            input: {
                json: {
                    criteria: {
                        categoryId: string;
                        criterionName: string;
                    }[];
                    rows: {
                        code: string;
                        points: string;
                    }[];
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                errors: {
                    categoryId: string | null;
                    categoryName: string | null;
                    items: string[];
                    kind: "inactive" | "duplicateCode" | "invalidRow" | "tooManyDecimals" | "unknownCode" | "inSeveralCategories" | "notComing" | "aboveMax";
                }[];
                warnings: {
                    categoryId: string | null;
                    categoryName: string | null;
                    items: string[];
                    kind: "notInPickedCategories" | "missingFromFile";
                }[];
                categories: {
                    categoryId: string;
                    categoryName: string;
                    criterionName: string;
                    toWrite: number;
                    overwrites: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/scores/import": {
        $post: {
            input: {
                json: {
                    criteria: {
                        categoryId: string;
                        criterionName: string;
                    }[];
                    rows: {
                        code: string;
                        points: string;
                    }[];
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                errors: {
                    categoryId: string | null;
                    categoryName: string | null;
                    items: string[];
                    kind: "inactive" | "duplicateCode" | "invalidRow" | "tooManyDecimals" | "unknownCode" | "inSeveralCategories" | "notComing" | "aboveMax";
                }[];
                warnings: {
                    categoryId: string | null;
                    categoryName: string | null;
                    items: string[];
                    kind: "notInPickedCategories" | "missingFromFile";
                }[];
                categories: {
                    categoryId: string;
                    categoryName: string;
                    criterionName: string;
                    toWrite: number;
                    overwrites: number;
                }[];
                written: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/turn-ins/changes": {
        $get: {
            input: {
                query: {
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                changes: {
                    registrationId: string;
                    active: boolean;
                    turnedInAt: string | null;
                    participations: {
                        id: string;
                        isMain: boolean;
                        categoryId: string | null;
                        subcategoryId: string | null;
                        participantGroup: {
                            id: string;
                            name: string;
                        } | null;
                        categoryLabelName: string | null;
                        turnedInAt: string | null;
                    }[];
                    attended: boolean;
                    willAttend: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id/turn-in": {
        $patch: {
            input: {
                json: {
                    turnedIn: boolean;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    turnedIn: boolean;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/categories/:categoryId/turn-in": {
        $post: {
            input: {
                json: {
                    subcategoryId: string | null;
                    categoryName: string;
                    subcategoryName: string | null;
                    count: number;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    categoryId: string;
                };
            };
            output: {
                turnedIn: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/certificates/changes": {
        $get: {
            input: {
                query: {
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                changes: {
                    registrationId: string;
                    active: boolean;
                    participations: {
                        id: string;
                        isMain: boolean;
                        categoryId: string | null;
                        subcategoryId: string | null;
                        certificateWritten: boolean;
                    }[];
                    attended: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/registrations/:id/certificate": {
        $patch: {
            input: {
                json: {
                    certificateWritten: boolean;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                message: string;
            };
            outputFormat: "json";
            status: 404;
        } | {
            input: {
                json: {
                    certificateWritten: boolean;
                    categoryId?: string | undefined;
                };
            } & {
                param: {
                    id: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/hotels": {
        $get: {
            input: {};
            output: {
                hotels: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string | null;
                    address: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/hotels": {
        $post: {
            input: {
                json: {
                    name: string;
                    shortName?: string | null | undefined;
                    address?: string | null | undefined;
                };
            };
            output: {
                hotel: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string | null;
                    address: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/hotels/:hotelId": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    shortName?: string | null | undefined;
                    address?: string | null | undefined;
                };
            } & {
                param: {
                    hotelId: string;
                };
            };
            output: {
                hotel: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    shortName: string | null;
                    address: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/hotels": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                eventHotels: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    hotelId: string;
                    capacity: number | null;
                    position: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/hotels": {
        $post: {
            input: {
                json: {
                    hotelId: string;
                    position?: number | undefined;
                    capacity?: number | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                eventHotel: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    hotelId: string;
                    capacity: number | null;
                    position: number;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/hotels/:eventHotelId": {
        $patch: {
            input: {
                json: {
                    capacity?: number | null | undefined;
                    position?: number | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    eventHotelId: string;
                };
            };
            output: {
                eventHotel: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    hotelId: string;
                    capacity: number | null;
                    position: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/hotels/:eventHotelId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                } & {
                    eventHotelId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/hotels/copy-from/:sourceEventId": {
        $post: {
            input: {
                param: {
                    eventId: string;
                } & {
                    sourceEventId: string;
                };
            };
            output: {
                copied: {
                    hotels: number;
                    rooms: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/buses": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                buses: {
                    escorts: {
                        subject: string;
                        name: string | null;
                    }[];
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    name: string;
                    operator: string | null;
                    capacity: number | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    departurePoint: string | null;
                    departsAt: string | null;
                    escortSubjects: string[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/buses/:busId/escorts": {
        $put: {
            input: {
                json: {
                    subjects: string[];
                    grantRole?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    busId: string;
                };
            };
            output: {
                bus: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    name: string;
                    operator: string | null;
                    capacity: number | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    departurePoint: string | null;
                    departsAt: string | null;
                    escortSubjects: string[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/buses": {
        $post: {
            input: {
                json: {
                    name: string;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    capacity?: number | null | undefined;
                    operator?: string | null | undefined;
                    departurePoint?: string | null | undefined;
                    departsAt?: unknown;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                bus: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    name: string;
                    operator: string | null;
                    capacity: number | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    departurePoint: string | null;
                    departsAt: string | null;
                    escortSubjects: string[];
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/buses/:busId": {
        $patch: {
            input: {
                json: {
                    name?: string | undefined;
                    transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | undefined;
                    capacity?: number | null | undefined;
                    operator?: string | null | undefined;
                    departurePoint?: string | null | undefined;
                    departsAt?: unknown;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    busId: string;
                };
            };
            output: {
                bus: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    name: string;
                    operator: string | null;
                    capacity: number | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv";
                    departurePoint: string | null;
                    departsAt: string | null;
                    escortSubjects: string[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/buses/:busId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                } & {
                    busId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/bus": {
        $patch: {
            input: {
                json: {
                    busId: string | null;
                    pinned?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/bus-assignments": {
        $patch: {
            input: {
                json: {
                    busId: string | null;
                    registrationIds: string[];
                    pinned?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/travel-groups": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                travelGroups: {
                    group: {
                        id: string;
                        createdAt: string;
                        updatedAt: string;
                        eventId: string;
                        schoolId: string | null;
                        ownerRegistrationId: string | null;
                        name: string;
                        note: string | null;
                    };
                    members: {
                        id: string;
                        createdAt: string;
                        updatedAt: string;
                        code: string;
                        logtoSubject: string;
                        eventId: string;
                        participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                        categoryId: string | null;
                        subcategoryId: string | null;
                        categoryLabelId: string | null;
                        grade: number | null;
                        schoolId: string | null;
                        participantGroupId: string | null;
                        region: string | null;
                        settlement: string | null;
                        diet: "omnivore" | "no_pork" | "vegetarian" | null;
                        tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                        tshirtGender: "male" | "female" | null;
                        guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                        parentName: string | null;
                        parentPhoneNumber: string | null;
                        guardianName: string | null;
                        guardianPhoneNumber: string | null;
                        guardianSubject: string | null;
                        transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                        transportationOptions: {
                            [x: string]: string;
                        } | null;
                        accommodationType: "personal" | "organized" | null;
                        payment: {
                            all?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            accommodation?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            transport?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                        } | null;
                        certificateWritten: boolean;
                        turnedInAt: string | null;
                        status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                        cancellationReason: string | null;
                        cancelledAt: string | null;
                        cancelledBySubject: string | null;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/travel-group": {
        $patch: {
            input: {
                json: {
                    travelGroupId: string | null;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/travel-groups/:travelGroupId/split": {
        $post: {
            input: {
                json: {
                    registrationIds: string[];
                    eventHotelId?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    travelGroupId: string;
                };
            };
            output: {
                travelGroup: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    schoolId: string | null;
                    ownerRegistrationId: string | null;
                    name: string;
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/accommodation/board": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                board: {
                    eventHotelId: string;
                    hotelId: string;
                    name: string;
                    capacity: number | null;
                    groups: {
                        group: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventId: string;
                            schoolId: string | null;
                            ownerRegistrationId: string | null;
                            name: string;
                            note: string | null;
                        };
                        members: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            code: string;
                            logtoSubject: string;
                            eventId: string;
                            participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                            categoryId: string | null;
                            subcategoryId: string | null;
                            categoryLabelId: string | null;
                            grade: number | null;
                            schoolId: string | null;
                            participantGroupId: string | null;
                            region: string | null;
                            settlement: string | null;
                            diet: "omnivore" | "no_pork" | "vegetarian" | null;
                            tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                            tshirtGender: "male" | "female" | null;
                            guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                            parentName: string | null;
                            parentPhoneNumber: string | null;
                            guardianName: string | null;
                            guardianPhoneNumber: string | null;
                            guardianSubject: string | null;
                            transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                            transportationOptions: {
                                [x: string]: string;
                            } | null;
                            accommodationType: "personal" | "organized" | null;
                            payment: {
                                all?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                                accommodation?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                                transport?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                            } | null;
                            certificateWritten: boolean;
                            turnedInAt: string | null;
                            status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                            cancellationReason: string | null;
                            cancelledAt: string | null;
                            cancelledBySubject: string | null;
                        }[];
                        placement: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventId: string;
                            travelGroupId: string;
                            eventHotelId: string;
                            source: "manual" | "algorithm";
                            pinned: boolean;
                            runId: string | null;
                        };
                    }[];
                    rooms: {
                        room: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventHotelId: string;
                            label: string;
                            capacity: number | null;
                        };
                        occupants: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            roomId: string;
                            registrationId: string;
                            assignedBy: string | null;
                        }[];
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placement-preview": {
        $post: {
            input: {
                json: {
                    mode?: "incremental" | "reset" | undefined;
                    assignBuses?: boolean | undefined;
                    respectBusCohesion?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                diff: {
                    hotelChanges: {
                        travelGroupId: string;
                        travelGroupName: string;
                        size: number;
                        fromEventHotelId: string | null;
                        toEventHotelId: string;
                        clearedRoomAssignments: number;
                    }[];
                    hotelRemovals: {
                        travelGroupId: string;
                        travelGroupName: string;
                        clearedRoomAssignments: number;
                    }[];
                    unplaceableGroups: {
                        travelGroupId: string;
                        travelGroupName: string;
                        size: number;
                        reason: string;
                    }[];
                    hotelOccupancy: {
                        eventHotelId: string;
                        hotelName: string;
                        capacity: number | null;
                        before: number;
                        after: number;
                    }[];
                    busChanges: {
                        travelGroupId: string;
                        travelGroupName: string;
                        fromBusId: string | null;
                        toBusId: string;
                        registrationIds: string[];
                    }[];
                    busRemovals: string[];
                    diagnostics: {
                        studentOnlyGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                        }[];
                        crossBusGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            busIds: string[];
                        }[];
                        unseatedRegistrationIds: string[];
                    };
                    summary: {
                        groupsPlaced: number;
                        groupsMoved: number;
                        groupsUnchanged: number;
                        groupsPinned: number;
                        roomAssignmentsCleared: number;
                    };
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placement-runs": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                runs: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    status: "proposed" | "committed" | "discarded";
                    mode: "incremental" | "reset";
                    params: {
                        mode: "incremental" | "reset";
                        assignBuses: boolean;
                        respectBusCohesion: boolean;
                    } | null;
                    diff: {
                        hotelChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            fromEventHotelId: string | null;
                            toEventHotelId: string;
                            clearedRoomAssignments: number;
                        }[];
                        hotelRemovals: {
                            travelGroupId: string;
                            travelGroupName: string;
                            clearedRoomAssignments: number;
                        }[];
                        unplaceableGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            reason: string;
                        }[];
                        hotelOccupancy: {
                            eventHotelId: string;
                            hotelName: string;
                            capacity: number | null;
                            before: number;
                            after: number;
                        }[];
                        busChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            fromBusId: string | null;
                            toBusId: string;
                            registrationIds: string[];
                        }[];
                        busRemovals: string[];
                        diagnostics: {
                            studentOnlyGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                size: number;
                            }[];
                            crossBusGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                busIds: string[];
                            }[];
                            unseatedRegistrationIds: string[];
                        };
                        summary: {
                            groupsPlaced: number;
                            groupsMoved: number;
                            groupsUnchanged: number;
                            groupsPinned: number;
                            roomAssignmentsCleared: number;
                        };
                    } | null;
                    createdBy: string | null;
                    committedAt: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placement-runs": {
        $post: {
            input: {
                json: {
                    mode?: "incremental" | "reset" | undefined;
                    assignBuses?: boolean | undefined;
                    respectBusCohesion?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                run: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    status: "proposed" | "committed" | "discarded";
                    mode: "incremental" | "reset";
                    params: {
                        mode: "incremental" | "reset";
                        assignBuses: boolean;
                        respectBusCohesion: boolean;
                    } | null;
                    diff: {
                        hotelChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            fromEventHotelId: string | null;
                            toEventHotelId: string;
                            clearedRoomAssignments: number;
                        }[];
                        hotelRemovals: {
                            travelGroupId: string;
                            travelGroupName: string;
                            clearedRoomAssignments: number;
                        }[];
                        unplaceableGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            reason: string;
                        }[];
                        hotelOccupancy: {
                            eventHotelId: string;
                            hotelName: string;
                            capacity: number | null;
                            before: number;
                            after: number;
                        }[];
                        busChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            fromBusId: string | null;
                            toBusId: string;
                            registrationIds: string[];
                        }[];
                        busRemovals: string[];
                        diagnostics: {
                            studentOnlyGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                size: number;
                            }[];
                            crossBusGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                busIds: string[];
                            }[];
                            unseatedRegistrationIds: string[];
                        };
                        summary: {
                            groupsPlaced: number;
                            groupsMoved: number;
                            groupsUnchanged: number;
                            groupsPinned: number;
                            roomAssignmentsCleared: number;
                        };
                    } | null;
                    createdBy: string | null;
                    committedAt: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/accommodation/placement-runs/:runId/commit": {
        $post: {
            input: {
                param: {
                    eventId: string;
                } & {
                    runId: string;
                };
            };
            output: {
                run: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    status: "proposed" | "committed" | "discarded";
                    mode: "incremental" | "reset";
                    params: {
                        mode: "incremental" | "reset";
                        assignBuses: boolean;
                        respectBusCohesion: boolean;
                    } | null;
                    diff: {
                        hotelChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            fromEventHotelId: string | null;
                            toEventHotelId: string;
                            clearedRoomAssignments: number;
                        }[];
                        hotelRemovals: {
                            travelGroupId: string;
                            travelGroupName: string;
                            clearedRoomAssignments: number;
                        }[];
                        unplaceableGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            reason: string;
                        }[];
                        hotelOccupancy: {
                            eventHotelId: string;
                            hotelName: string;
                            capacity: number | null;
                            before: number;
                            after: number;
                        }[];
                        busChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            fromBusId: string | null;
                            toBusId: string;
                            registrationIds: string[];
                        }[];
                        busRemovals: string[];
                        diagnostics: {
                            studentOnlyGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                size: number;
                            }[];
                            crossBusGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                busIds: string[];
                            }[];
                            unseatedRegistrationIds: string[];
                        };
                        summary: {
                            groupsPlaced: number;
                            groupsMoved: number;
                            groupsUnchanged: number;
                            groupsPinned: number;
                            roomAssignmentsCleared: number;
                        };
                    } | null;
                    createdBy: string | null;
                    committedAt: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placement-runs/:runId/discard": {
        $post: {
            input: {
                param: {
                    eventId: string;
                } & {
                    runId: string;
                };
            };
            output: {
                run: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    status: "proposed" | "committed" | "discarded";
                    mode: "incremental" | "reset";
                    params: {
                        mode: "incremental" | "reset";
                        assignBuses: boolean;
                        respectBusCohesion: boolean;
                    } | null;
                    diff: {
                        hotelChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            fromEventHotelId: string | null;
                            toEventHotelId: string;
                            clearedRoomAssignments: number;
                        }[];
                        hotelRemovals: {
                            travelGroupId: string;
                            travelGroupName: string;
                            clearedRoomAssignments: number;
                        }[];
                        unplaceableGroups: {
                            travelGroupId: string;
                            travelGroupName: string;
                            size: number;
                            reason: string;
                        }[];
                        hotelOccupancy: {
                            eventHotelId: string;
                            hotelName: string;
                            capacity: number | null;
                            before: number;
                            after: number;
                        }[];
                        busChanges: {
                            travelGroupId: string;
                            travelGroupName: string;
                            fromBusId: string | null;
                            toBusId: string;
                            registrationIds: string[];
                        }[];
                        busRemovals: string[];
                        diagnostics: {
                            studentOnlyGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                size: number;
                            }[];
                            crossBusGroups: {
                                travelGroupId: string;
                                travelGroupName: string;
                                busIds: string[];
                            }[];
                            unseatedRegistrationIds: string[];
                        };
                        summary: {
                            groupsPlaced: number;
                            groupsMoved: number;
                            groupsUnchanged: number;
                            groupsPinned: number;
                            roomAssignmentsCleared: number;
                        };
                    } | null;
                    createdBy: string | null;
                    committedAt: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placements/:travelGroupId": {
        $patch: {
            input: {
                json: {
                    eventHotelId: string;
                    pinned?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    travelGroupId: string;
                };
            };
            output: {
                placement: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    travelGroupId: string;
                    eventHotelId: string;
                    source: "manual" | "algorithm";
                    pinned: boolean;
                    runId: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/accommodation/placements/:travelGroupId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                } & {
                    travelGroupId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/hotels/:eventHotelId/board": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    eventHotelId: string;
                };
            };
            output: {
                board: {
                    eventHotelId: string;
                    hotelId: string;
                    name: string;
                    capacity: number | null;
                    groups: {
                        group: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventId: string;
                            schoolId: string | null;
                            ownerRegistrationId: string | null;
                            name: string;
                            note: string | null;
                        };
                        members: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            code: string;
                            logtoSubject: string;
                            eventId: string;
                            participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                            categoryId: string | null;
                            subcategoryId: string | null;
                            categoryLabelId: string | null;
                            grade: number | null;
                            schoolId: string | null;
                            participantGroupId: string | null;
                            region: string | null;
                            settlement: string | null;
                            diet: "omnivore" | "no_pork" | "vegetarian" | null;
                            tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                            tshirtGender: "male" | "female" | null;
                            guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                            parentName: string | null;
                            parentPhoneNumber: string | null;
                            guardianName: string | null;
                            guardianPhoneNumber: string | null;
                            guardianSubject: string | null;
                            transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                            transportationOptions: {
                                [x: string]: string;
                            } | null;
                            accommodationType: "personal" | "organized" | null;
                            payment: {
                                all?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                                accommodation?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                                transport?: {
                                    payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                    grantSource?: string | null | undefined;
                                    transactionType?: "bank-transfer" | "cash" | null | undefined;
                                    invoiceDetails?: {
                                        eik?: string | null | undefined;
                                        name?: string | null | undefined;
                                        address?: string | null | undefined;
                                        vat?: string | null | undefined;
                                        mol?: string | null | undefined;
                                    } | null | undefined;
                                } | null | undefined;
                            } | null;
                            certificateWritten: boolean;
                            turnedInAt: string | null;
                            status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                            cancellationReason: string | null;
                            cancelledAt: string | null;
                            cancelledBySubject: string | null;
                        }[];
                        placement: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventId: string;
                            travelGroupId: string;
                            eventHotelId: string;
                            source: "manual" | "algorithm";
                            pinned: boolean;
                            runId: string | null;
                        };
                    }[];
                    rooms: {
                        room: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            eventHotelId: string;
                            label: string;
                            capacity: number | null;
                        };
                        occupants: {
                            id: string;
                            createdAt: string;
                            updatedAt: string;
                            roomId: string;
                            registrationId: string;
                            assignedBy: string | null;
                        }[];
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/hotels/:eventHotelId/rooms": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    eventHotelId: string;
                };
            };
            output: {
                rooms: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventHotelId: string;
                    label: string;
                    capacity: number | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/hotels/:eventHotelId/rooms": {
        $post: {
            input: {
                json: {
                    label: string;
                    capacity?: number | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    eventHotelId: string;
                };
            };
            output: {
                room: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventHotelId: string;
                    label: string;
                    capacity: number | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/rooms/:roomId": {
        $patch: {
            input: {
                json: {
                    label?: string | undefined;
                    capacity?: number | null | undefined;
                };
            } & {
                param: {
                    roomId: string;
                };
            };
            output: {
                room: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventHotelId: string;
                    label: string;
                    capacity: number | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/rooms/:roomId": {
        $delete: {
            input: {
                param: {
                    roomId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/rooms/:roomId/occupants": {
        $put: {
            input: {
                json: {
                    registrationIds: string[];
                };
            } & {
                param: {
                    roomId: string;
                };
            };
            output: {
                result: {
                    occupants: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/participants/:registrationId/arrival": {
        $post: {
            input: {
                json: {
                    status: "not_boarded" | "boarded" | "arrived" | "not_coming";
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/badge": {
        $post: {
            input: {
                json: {
                    issued?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/registry/changes": {
        $get: {
            input: {
                query: {
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                travelGroupsVersion: string;
                changes: {
                    registrationId: string;
                    active: boolean;
                    busId: string | null;
                    willAttend: boolean;
                    boardedAt: string | null;
                    arrivedAt: string | null;
                    note: string | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    incomplete: boolean;
                    additionalCategories: {
                        participationId: string;
                        categoryId: string;
                        name: string;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/boarding/changes": {
        $get: {
            input: {
                query: {
                    since?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                cursor: string;
                travelGroupsVersion: string;
                changes: {
                    registrationId: string;
                    active: boolean;
                    busId: string | null;
                    boardedAt: string | null;
                    willAttend: boolean;
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    transportStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    incomplete: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/boarding": {
        $post: {
            input: {
                json: {
                    boarded: boolean;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/logistics-call-status": {
        $patch: {
            input: {
                json: {
                    callStatus: "not_called" | "call_again" | "called";
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/not-coming": {
        $post: {
            input: {
                json: {
                    notComing: true;
                } | {
                    notComing: false;
                    board: boolean;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/boarding/not-boarded": {
        $post: {
            input: {
                json: {
                    registrationIds: string[];
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/substitution/lookup": {
        $post: {
            input: {
                json: {
                    query: string;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                found: false;
            } | {
                found: true;
                subject: string;
                profile: {
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    birthdate: string | null;
                    gender: "male" | "female" | null;
                    email: string | null;
                    phone: string | null;
                };
                alreadyRegistered: boolean;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/substitute": {
        $post: {
            input: {
                json: {
                    at: "coach" | "registry";
                    newcomer: {
                        subject: string;
                        givenName?: string | undefined;
                        familyName?: string | undefined;
                    } | {
                        email: string;
                        phone: string;
                        givenName: string;
                        familyName: string;
                    };
                    expectedBusId?: string | null | undefined;
                    completion?: {
                        categoryId: string;
                        grade: number;
                        tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl";
                        tshirtGender: "male" | "female";
                        parentName: string;
                        parentPhoneNumber: string;
                        guardianType: "teacher" | "parent" | "standalone" | "other";
                        middleName?: string | undefined;
                        birthdate?: string | undefined;
                        gender?: "male" | "female" | undefined;
                        categoryLabelId?: string | null | undefined;
                        diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                        guardianName?: string | null | undefined;
                        guardianPhoneNumber?: string | null | undefined;
                    } | undefined;
                    confirmBoarded?: boolean | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                replacementRegistrationId: string;
                affectedEventHotelIds: string[];
                participantCode: string;
                boardedAt: string | null;
                arrivedAt: string | null;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/completion": {
        $get: {
            input: {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                profile: {
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    birthdate: string | null;
                    gender: "male" | "female" | null;
                };
                registration: {
                    categoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    accommodationType: "personal" | "organized" | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/completion": {
        $put: {
            input: {
                json: {
                    categoryId: string;
                    grade: number;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl";
                    tshirtGender: "male" | "female";
                    parentName: string;
                    parentPhoneNumber: string;
                    guardianType: "teacher" | "parent" | "standalone" | "other";
                    middleName?: string | undefined;
                    birthdate?: string | undefined;
                    gender?: "male" | "female" | undefined;
                    categoryLabelId?: string | null | undefined;
                    diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                    guardianName?: string | null | undefined;
                    guardianPhoneNumber?: string | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/attendance-intent": {
        $patch: {
            input: {
                json: {
                    willAttend: boolean;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/call-status": {
        $patch: {
            input: {
                json: {
                    callStatus: "not_called" | "call_again" | "called";
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/note": {
        $patch: {
            input: {
                json: {
                    note: string | null;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                logistics: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    willAttend: boolean;
                    boardedAt: string | null;
                    boardedBy: string | null;
                    arrivedAt: string | null;
                    arrivedBy: string | null;
                    badgeIssuedAt: string | null;
                    badgeIssuedBy: string | null;
                    callStatus: "not_called" | "call_again" | "called";
                    logisticsCallStatus: "not_called" | "call_again" | "called";
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/travel-groups/:travelGroupId/note": {
        $patch: {
            input: {
                json: {
                    note: string | null;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    travelGroupId: string;
                };
            };
            output: {
                travelGroup: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    schoolId: string | null;
                    ownerRegistrationId: string | null;
                    name: string;
                    note: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/:registrationId/payment": {
        $patch: {
            input: {
                json: {
                    accommodationStatus?: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null | undefined;
                    transportStatus?: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null | undefined;
                };
            } & {
                param: {
                    eventId: string;
                } & {
                    registrationId: string;
                };
            };
            output: {
                payment: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    registrationId: string;
                    accommodationStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                    transportStatus: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null;
                    recordedBy: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants/lookup": {
        $post: {
            input: {
                json: {
                    email?: string | undefined;
                    phone?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                found: false;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        } | {
            input: {
                json: {
                    email?: string | undefined;
                    phone?: string | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                found: true;
                subject: string;
                profile: {
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    birthdate: string | null;
                    gender: string | null;
                    email: string | null;
                    phone: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/participants": {
        $post: {
            input: {
                json: {
                    identifier: {
                        email?: string | undefined;
                        phone?: string | undefined;
                    };
                    profile: {
                        givenName: string;
                        middleName: string;
                        familyName: string;
                        birthdate: string;
                        gender: "male" | "female";
                    };
                    form: {
                        participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                        categoryId?: string | null | undefined;
                        subcategoryId?: string | null | undefined;
                        categoryLabelId?: string | null | undefined;
                        grade?: number | null | undefined;
                        schoolId?: string | null | undefined;
                        region?: string | null | undefined;
                        settlement?: string | null | undefined;
                        diet?: "omnivore" | "no_pork" | "vegetarian" | null | undefined;
                        tshirtSize?: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null | undefined;
                        tshirtGender?: "male" | "female" | null | undefined;
                        guardianType?: "teacher" | "parent" | "standalone" | "other" | null | undefined;
                        parentName?: string | null | undefined;
                        parentPhoneNumber?: string | null | undefined;
                        guardianName?: string | null | undefined;
                        guardianPhoneNumber?: string | null | undefined;
                        guardianSubject?: string | null | undefined;
                        transportationType?: "personal" | "organized_sofia" | "organized_plovdiv" | null | undefined;
                        transportationOptions?: Record<string, string> | null | undefined;
                        accommodationType?: "personal" | "organized" | null | undefined;
                        payment?: {
                            all?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            accommodation?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                            transport?: {
                                payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                                grantSource?: string | null | undefined;
                                transactionType?: "bank-transfer" | "cash" | null | undefined;
                                invoiceDetails?: {
                                    eik?: string | null | undefined;
                                    name?: string | null | undefined;
                                    address?: string | null | undefined;
                                    vat?: string | null | undefined;
                                    mol?: string | null | undefined;
                                } | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    };
                    note?: string | undefined;
                    markArrived?: boolean | undefined;
                    payment?: {
                        accommodationStatus?: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null | undefined;
                        transportStatus?: "cash" | "cash_invoice" | "bank_transfer" | "proforma" | "scholarship" | "paid_outbound" | "paid_return" | null | undefined;
                    } | undefined;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: {
                registration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    code: string;
                    logtoSubject: string;
                    eventId: string;
                    participationRole: "student" | "teacher" | "director" | "parent" | "chaperone" | "driver";
                    categoryId: string | null;
                    subcategoryId: string | null;
                    categoryLabelId: string | null;
                    grade: number | null;
                    schoolId: string | null;
                    participantGroupId: string | null;
                    region: string | null;
                    settlement: string | null;
                    diet: "omnivore" | "no_pork" | "vegetarian" | null;
                    tshirtSize: "xs" | "s" | "m" | "l" | "xl" | "xxl" | null;
                    tshirtGender: "male" | "female" | null;
                    guardianType: "teacher" | "parent" | "standalone" | "other" | null;
                    parentName: string | null;
                    parentPhoneNumber: string | null;
                    guardianName: string | null;
                    guardianPhoneNumber: string | null;
                    guardianSubject: string | null;
                    transportationType: "personal" | "organized_sofia" | "organized_plovdiv" | null;
                    transportationOptions: {
                        [x: string]: string;
                    } | null;
                    accommodationType: "personal" | "organized" | null;
                    payment: {
                        all?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        accommodation?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                        transport?: {
                            payerType?: "school" | "self" | "company" | "grant" | null | undefined;
                            grantSource?: string | null | undefined;
                            transactionType?: "bank-transfer" | "cash" | null | undefined;
                            invoiceDetails?: {
                                eik?: string | null | undefined;
                                name?: string | null | undefined;
                                address?: string | null | undefined;
                                vat?: string | null | undefined;
                                mol?: string | null | undefined;
                            } | null | undefined;
                        } | null | undefined;
                    } | null;
                    certificateWritten: boolean;
                    turnedInAt: string | null;
                    status: "confirmed" | "waitlisted" | "cancelled_by_participant" | "cancelled_by_admin";
                    cancellationReason: string | null;
                    cancelledAt: string | null;
                    cancelledBySubject: string | null;
                };
                accountCreated: boolean;
            };
            outputFormat: "json";
            status: 201;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/audit-log": {
        $get: {
            input: {
                query: {
                    eventId?: string | undefined;
                    noEvent?: "true" | "false" | undefined;
                    module?: "accommodation" | "events" | "system" | "logistics" | "scoring" | "schedule" | "self_service" | undefined;
                    registrationId?: string | undefined;
                    actorSubject?: string | undefined;
                    action?: string | string[] | undefined;
                    from?: string | undefined;
                    to?: string | undefined;
                    before?: string | string[] | undefined;
                    limit?: string | string[] | undefined;
                };
            };
            output: {
                entries: {
                    actorName: string | null;
                    eventName: string | null;
                    module: AuditModule | null;
                    objectName: string | null;
                    objectDetails: string[] | null;
                    id: string;
                    seq: number;
                    eventId: string | null;
                    registrationId: string | null;
                    actorSubject: string;
                    actorKind: "user" | "service";
                    method: string;
                    route: string;
                    params: {
                        [x: string]: string;
                    };
                    body: hono_utils_types.JSONValue;
                    status: number;
                    createdAt: string;
                }[];
                nextBefore: number | null;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/audit-log/actors": {
        $get: {
            input: {
                query: {
                    eventId?: string | undefined;
                };
            };
            output: {
                actors: {
                    subject: string;
                    kind: AuditActorKind;
                    name: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/accounts/empty": {
        $get: {
            input: {};
            output: {
                accounts: {
                    id: string;
                    email: string | null;
                    phone: string | null;
                    name: string | null;
                    givenName: string | null;
                    middleName: string | null;
                    familyName: string | null;
                    createdAt: string;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/accounts/with-roles": {
        $get: {
            input: {};
            output: {
                accounts: {
                    subject: string;
                    name: string | null;
                    givenName: string | null;
                    familyName: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/accounts/roles": {
        $get: {
            input: {};
            output: {
                roles: {
                    id: string;
                    name: string;
                    permissions: string[];
                    grantable: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/accounts/search": {
        $get: {
            input: {
                query: {
                    q: string;
                };
            };
            output: {
                accounts: {
                    subject: string;
                    name: string | null;
                    givenName: string | null;
                    familyName: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/accounts": {
        $post: {
            input: {
                json: {
                    givenName: string;
                    familyName: string;
                    email: string;
                    phone: string;
                };
            };
            output: {
                credentials: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    password: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/accounts/:subject/roles": {
        $patch: {
            input: {
                param: {
                    subject: string;
                };
            } & {
                json: {
                    add: {
                        id: string;
                        name: string;
                    }[];
                    remove: {
                        id: string;
                        name: string;
                    }[];
                };
            };
            output: {
                account: {
                    subject: string;
                    name: string | null;
                    givenName: string | null;
                    familyName: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/accounts/:subject/names": {
        $patch: {
            input: {
                param: {
                    subject: string;
                };
            } & {
                json: {
                    givenName: string;
                    familyName: string;
                };
            };
            output: {
                account: {
                    subject: string;
                    name: string | null;
                    givenName: string | null;
                    familyName: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/logto-notifications": {
        $get: {
            input: {
                query: {
                    q?: string | undefined;
                    surface?: "connector" | "hook" | undefined;
                    handler?: string | string[] | undefined;
                    trigger?: string | string[] | undefined;
                    outcome?: "success" | "no_op" | "skipped" | "failed" | "rejected" | ("success" | "no_op" | "skipped" | "failed" | "rejected")[] | undefined;
                    from?: string | undefined;
                    to?: string | undefined;
                    page?: string | string[] | undefined;
                    size?: string | string[] | undefined;
                };
            };
            output: {
                total: number;
                page: number;
                size: number;
                entries: {
                    id: number;
                    receivedAt: string;
                    surface: "connector" | "hook";
                    handler: string;
                    trigger: string | null;
                    subject: string | null;
                    logtoUserId: string | null;
                    outcome: "success" | "no_op" | "skipped" | "failed" | "rejected";
                    detail: string | null;
                    durationMs: number | null;
                    statusCode: number;
                    appSha: string | null;
                    userName: string | null;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/schedule": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 304;
        } | {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                schedule: {
                    id: string | null;
                    eventId: string;
                    visible: boolean;
                    timelineLocked: boolean;
                    period: {
                        from: string;
                        to: string;
                    } | null;
                    staff: boolean;
                    canEdit: boolean;
                    locations: {
                        id: string;
                        name: string;
                        sortOrder: number;
                    }[];
                    days: {
                        date: string;
                        label: string | null;
                        outOfPeriod: boolean;
                        entries: {
                            id: string;
                            date: string;
                            startTime: string | null;
                            endTime: string | null;
                            title: string;
                            locationId: string | null;
                            locationName: string | null;
                            audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                            description: string;
                            links: string[];
                            mark: "new" | "changed" | null;
                            withdrawnAt: string | null;
                            updatedAt: string;
                            hidden?: boolean | undefined;
                            notes?: string | undefined;
                            owners?: {
                                subject: string;
                                name: string | null;
                                task: string;
                                overlapsWith: string[];
                            }[] | undefined;
                            updatedBy?: {
                                subject: string;
                                name: string | null;
                            } | null | undefined;
                        }[];
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/me/events/:eventId/schedule": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 304;
        } | {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                schedule: {
                    tabs: {
                        key: "students" | "mine";
                        label: string;
                        days: {
                            date: string;
                            label: string | null;
                            outOfPeriod: boolean;
                            entries: {
                                id: string;
                                date: string;
                                startTime: string | null;
                                endTime: string | null;
                                title: string;
                                locationId: string | null;
                                locationName: string | null;
                                audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                                description: string;
                                links: string[];
                                mark: "new" | "changed" | null;
                                withdrawnAt: string | null;
                                updatedAt: string;
                                hidden?: boolean | undefined;
                                notes?: string | undefined;
                                owners?: {
                                    subject: string;
                                    name: string | null;
                                    task: string;
                                    overlapsWith: string[];
                                }[] | undefined;
                                updatedBy?: {
                                    subject: string;
                                    name: string | null;
                                } | null | undefined;
                            }[];
                        }[];
                    }[];
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/my-tasks": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                days: {
                    date: string;
                    dayLabel: string | null;
                    entries: {
                        id: string;
                        date: string;
                        startTime: string | null;
                        endTime: string | null;
                        title: string;
                        locationName: string | null;
                        hidden: boolean;
                        withdrawn: boolean;
                        task: string;
                        overlapsWith: {
                            id: string;
                            title: string;
                            startTime: string | null;
                            endTime: string | null;
                        }[];
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule": {
        $patch: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    visible?: boolean | undefined;
                    timelineLocked?: boolean | undefined;
                };
            };
            output: {
                schedule: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    eventId: string;
                    visible: boolean;
                    timelineLocked: boolean;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    date: string;
                    title: string;
                    startTime?: string | null | undefined;
                    endTime?: string | null | undefined;
                    locationId?: string | null | undefined;
                    audiences?: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[] | undefined;
                    description?: string | undefined;
                    notes?: string | undefined;
                    links?: string[] | undefined;
                    hidden?: boolean | undefined;
                    owners?: {
                        subject: string;
                        task?: string | undefined;
                    }[] | undefined;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId": {
        $patch: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                json: {
                    expectedUpdatedAt: unknown;
                    date?: string | undefined;
                    startTime?: string | null | undefined;
                    endTime?: string | null | undefined;
                    title?: string | undefined;
                    locationId?: string | null | undefined;
                    audiences?: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[] | undefined;
                    description?: string | undefined;
                    notes?: string | undefined;
                    links?: string[] | undefined;
                    owners?: {
                        subject: string;
                        task?: string | undefined;
                    }[] | undefined;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId/history": {
        $get: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            };
            output: {
                history: {
                    id: string;
                    at: string;
                    actorSubject: string;
                    actorName: string | null;
                    action: "hidden" | "created" | "copied" | "updated" | "moved" | "shown" | "withdrawn" | "restored" | "owners";
                    changes: {
                        field: "date" | "startTime" | "endTime" | "title" | "audiences" | "description" | "notes" | "links" | "owners" | "location";
                        from: string | string[] | null;
                        to: string | string[] | null;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId/move": {
        $post: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                json: {
                    expectedUpdatedAt: unknown;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId/hidden": {
        $post: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                json: {
                    expectedUpdatedAt: unknown;
                    hidden: boolean;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/days/:date/hidden": {
        $post: {
            input: {
                param: {
                    eventId: string;
                    date: string;
                };
            } & {
                json: {
                    hidden: boolean;
                };
            };
            output: {
                updated: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                query: {
                    expectedUpdatedAt: string | string[];
                };
            } & {
                json: {
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId/restore": {
        $post: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                json: {
                    expectedUpdatedAt: unknown;
                };
            };
            output: {
                entry: {
                    id: string;
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationId: string | null;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    description: string;
                    links: string[];
                    mark: "new" | "changed" | null;
                    withdrawnAt: string | null;
                    updatedAt: string;
                    hidden?: boolean | undefined;
                    notes?: string | undefined;
                    owners?: {
                        subject: string;
                        name: string | null;
                        task: string;
                        overlapsWith: string[];
                    }[] | undefined;
                    updatedBy?: {
                        subject: string;
                        name: string | null;
                    } | null | undefined;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/entries/:entryId/purge": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                    entryId: string;
                };
            } & {
                query: {
                    expectedUpdatedAt: string | string[];
                };
            } & {
                json: {
                    date: string;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/schedule/locations": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                locations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    scheduleId: string;
                    name: string;
                    sortOrder: number;
                    usage: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/locations": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    name: string;
                    sortOrder?: number | undefined;
                };
            };
            output: {
                location: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    scheduleId: string;
                    name: string;
                    sortOrder: number;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/schedule/locations/:locationId": {
        $patch: {
            input: {
                param: {
                    eventId: string;
                    locationId: string;
                };
            } & {
                json: {
                    name?: string | undefined;
                    sortOrder?: number | undefined;
                };
            };
            output: {
                location: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    scheduleId: string;
                    name: string;
                    sortOrder: number;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/locations/:locationId": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                    locationId: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/events/:eventId/schedule/copy-source": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                query: {
                    sourceEventId: string;
                };
            };
            output: {
                entries: {
                    id: string;
                    date: string;
                    dayLabel: string | null;
                    startTime: string | null;
                    endTime: string | null;
                    title: string;
                    locationName: string | null;
                    audiences: ("jury" | "students" | "teachers" | "parents" | "chaperones" | "staff")[];
                    hidden: boolean;
                }[];
                locations: {
                    id: string;
                    name: string;
                    sortOrder: number;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/copy": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    sourceEventId: string;
                    entryIds?: string[] | undefined;
                    locationIds?: string[] | undefined;
                };
            };
            output: {
                entries: number;
                locations: number;
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/schedule/export.xlsx": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {};
            outputFormat: "body";
            status: 200;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/events/:eventId/team": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                members: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                    staff: boolean;
                    escortRole: boolean;
                    registered: boolean;
                    ownerOf: number;
                    escortOf: string | null;
                    workDeclarations: {
                        declarationId: string;
                        name: string;
                        validUntil: string | null;
                        expiringSoon: boolean;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/team/candidates": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                query: {
                    q: string;
                };
            };
            output: {
                candidates: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    inTeam: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/team/roles": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                roles: {
                    id: string;
                    name: string;
                    permissions: string[];
                    grantable: boolean;
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/team/:subject/roles": {
        $patch: {
            input: {
                param: {
                    eventId: string;
                    subject: string;
                };
            } & {
                json: {
                    add: {
                        id: string;
                        name: string;
                    }[];
                    remove: {
                        id: string;
                        name: string;
                    }[];
                };
            };
            output: {
                members: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                    staff: boolean;
                    escortRole: boolean;
                    registered: boolean;
                    ownerOf: number;
                    escortOf: string | null;
                    workDeclarations: {
                        declarationId: string;
                        name: string;
                        validUntil: string | null;
                        expiringSoon: boolean;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/team": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    subjects: string[];
                };
            };
            output: {
                members: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    roles: {
                        id: string;
                        name: string;
                        permissions: string[];
                    }[];
                    staff: boolean;
                    escortRole: boolean;
                    registered: boolean;
                    ownerOf: number;
                    escortOf: string | null;
                    workDeclarations: {
                        declarationId: string;
                        name: string;
                        validUntil: string | null;
                        expiringSoon: boolean;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/events/:eventId/team/accounts": {
        $post: {
            input: {
                param: {
                    eventId: string;
                };
            } & {
                json: {
                    givenName: string;
                    familyName: string;
                    email: string;
                    phone: string;
                };
            };
            output: {
                credentials: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    password: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/events/:eventId/team/:subject": {
        $delete: {
            input: {
                param: {
                    eventId: string;
                    subject: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/protocols/sample-template": {
        $get: {
            input: {};
            output: never;
            outputFormat: "body";
            status: 200;
        };
    };
} & {
    "/events/:eventId/protocols/warnings": {
        $get: {
            input: {
                param: {
                    eventId: string;
                };
            };
            output: {
                categoryName: string;
                subcategoryName: string | null;
                participantCount: number;
                pendingCount: number;
                unfinishedDraftCount: number;
                noCurrentPhaseWithTopN: boolean;
                categoryId: string;
                subcategoryId: string | null;
            }[];
            outputFormat: "json";
            status: 200;
        };
    };
} & {
    "/events/:eventId/protocols": {
        $post: {
            input: {
                form: {
                    template: z.core.File;
                    options: string;
                };
            } & {
                param: {
                    eventId: string;
                };
            };
            output: never;
            outputFormat: "body";
            status: 200;
        };
    };
}, "/"> | hono_types.MergeSchemaPath<{
    "/work-declarations": {
        $get: {
            input: {};
            output: {
                declarations: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    description: string;
                    validityDays: number | null;
                    archivedAt: string | null;
                    counts: {
                        valid: number;
                        expiringSoon: number;
                        expired: number;
                    };
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/work-declarations": {
        $post: {
            input: {
                json: {
                    name: string;
                    description?: string | undefined;
                    validityDays?: number | null | undefined;
                };
            };
            output: {
                declaration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    description: string;
                    validityDays: number | null;
                    archivedAt: string | null;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/work-declarations/:id": {
        $patch: {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    name?: string | undefined;
                    description?: string | undefined;
                    validityDays?: number | null | undefined;
                    archived?: boolean | undefined;
                };
            };
            output: {
                declaration: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    name: string;
                    description: string;
                    validityDays: number | null;
                    archivedAt: string | null;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/work-declarations/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
} & {
    "/work-declarations/signers": {
        $get: {
            input: {};
            output: {
                signers: {
                    subject: string;
                    name: string | null;
                    email: string | null;
                    phone: string | null;
                    username: string | null;
                    signatures: {
                        id: string;
                        declarationId: string;
                        signedOn: string;
                        validUntil: string | null;
                        status: "valid" | "expiring_soon" | "expired";
                        current: boolean;
                        active: boolean;
                        recordedBy: string;
                        createdAt: string;
                    }[];
                }[];
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/work-declaration-signatures": {
        $post: {
            input: {
                json: {
                    declarationId: string;
                    declarationName: string;
                    subject: string;
                    signedOn: string;
                };
            };
            output: {
                signature: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    declarationId: string;
                    subject: string;
                    signedOn: string;
                    recordedBy: string;
                };
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/work-declaration-signatures/:id": {
        $patch: {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    signedOn: string;
                };
            };
            output: {
                signature: {
                    id: string;
                    createdAt: string;
                    updatedAt: string;
                    declarationId: string;
                    subject: string;
                    signedOn: string;
                    recordedBy: string;
                };
            };
            outputFormat: "json";
            status: hono_utils_http_status.ContentfulStatusCode;
        };
    };
} & {
    "/work-declaration-signatures/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: null;
            outputFormat: "body";
            status: 204;
        };
    };
}, "/">, "/", "*">;
/**
 * The end-to-end type of the `/api` sub-app, consumed by the frontend Hono RPC
 * client (`hc<ApiType>`). Paths are relative to the `/api` mount (e.g.
 * `/events`), so the client is created with that base URL.
 */
type ApiType = ReturnType<typeof buildApiApp>;

export type { ApiType };
