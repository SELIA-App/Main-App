import { z } from "zod";
import { isBirthdateInRange } from "./birthdate";

const personNameBaseSchema = z
  .string({ error: "Името трябва да е текст" })
  .trim()
  .min(2, "Името трябва да съдържа поне 2 символа")
  .regex(
    /^[А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*(?: [А-Яа-яЁёЍѝ]+(?:[-'’][А-Яа-яЁёЍѝ]+)*)*$/,
    "Името трябва да съдържа само букви на кирилица, единични интервали, тирета или апострофи",
  )
  .refine(
    (value) =>
      value
        .split(" ")
        .every(
          (word) => (word.match(/[А-Яа-яЁёЍѝ]/g)?.length ?? 0) >= 2,
        ),
    "Всяка част от името трябва да съдържа поне две букви на кирилица",
  );

export const personNameSchema = personNameBaseSchema.max(
  128,
  "Името не може да е по-дълго от 128 символа",
);

export const singlePersonNameSchema = personNameBaseSchema.max(
  32,
  "Името не може да е по-дълго от 32 символа",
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
        "Рождената дата трябва да е през последните 100 години и не може да е в бъдещето",
      ),
    gender: z.enum(["male", "female"]),
    customData: z.record(z.string(), z.unknown()),
  });
