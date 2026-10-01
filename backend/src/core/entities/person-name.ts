import { z } from "zod";

export const personNameSchema = z
  .string({ error: "Name must be a string" })
  .trim()
  .min(2, "Name must contain at least 2 characters")
  .max(128, "Name must not exceed 128 characters")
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
