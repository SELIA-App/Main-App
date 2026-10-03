import { z } from "zod";
import { isBirthdateInRange } from "./birthdate";

const personNameBaseSchema = z
  .string({ error: "Name must be a string" })
  .trim()
  .min(2, "Name must contain at least 2 characters")
  .regex(
    /^[А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*(?: [А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*)*$/,
    "Name must contain only Cyrillic letters with single spaces, hyphens, or apostrophes",
  )
  .refine(
    (value) =>
      value
        .split(" ")
        .every(
          (word) => (word.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) >= 2,
        ),
    "Every part of the name must contain at least two Cyrillic letters",
  );

export const personNameSchema = personNameBaseSchema.max(
  128,
  "Name must not exceed 128 characters",
);

export const singlePersonNameSchema = personNameBaseSchema.max(
  32,
  "Name must not exceed 32 characters",
);

export const participantProfileNameSchema = z.object({
  givenName: singlePersonNameSchema,
  middleName: singlePersonNameSchema,
  familyName: singlePersonNameSchema,
});

/** Profile fields that must exist before a participant can register. */
export const participantRegistrationProfileSchema =
  participantProfileNameSchema.extend({
    birthdate: z
      .iso.date()
      .refine(
        (value) => isBirthdateInRange(value),
        "Birthdate must be within the last 100 years and not in the future",
      ),
    gender: z.enum(["male", "female"]),
    customData: z.record(z.string(), z.unknown()),
  });
