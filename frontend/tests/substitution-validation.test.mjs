import assert from "node:assert/strict";
import test from "node:test";
import {
  validateSingleCyrillicName,
  validateParentName,
  validateBulgarianPhone,
  validateGuardianPhone,
  normalizeGuardianPhone,
  validateBirthdateAndAge,
} from "../src/ui/lib/participantValidation.ts";
import { isAtLeastAge } from "../src/lib/datetime.ts";
import { formatCancellationTooltip } from "../src/ui/lib/participantReplacement.ts";

test("validateSingleCyrillicName validates single names in Cyrillic", () => {
  assert.equal(validateSingleCyrillicName("Иван", "Име"), null);
  assert.equal(validateSingleCyrillicName("Анна-Мария", "Име"), null);
  assert.equal(validateSingleCyrillicName("Георгиев", "Фамилия"), null);

  assert.ok(validateSingleCyrillicName("", "Име"));
  assert.ok(validateSingleCyrillicName("А", "Име"));
  assert.ok(validateSingleCyrillicName("John", "Име"));
  assert.ok(validateSingleCyrillicName("Иван123", "Име"));
  assert.ok(validateSingleCyrillicName("А Б", "Име"));
  assert.ok(validateSingleCyrillicName("А".repeat(33), "Име"));
});

test("validateParentName validates full Cyrillic name", () => {
  assert.equal(validateParentName("Мария Иванова"), null);
  assert.equal(validateParentName("Мария Пенова Коцева"), null);
  assert.equal(validateParentName("Мария  Пенова  Коцева"), null);
  assert.equal(validateParentName("Мария\u00A0Пенова\u00A0Коцева"), null);
  assert.equal(validateParentName("Димитър Попов-Георгиев"), null);

  assert.ok(validateParentName(""));
  assert.ok(validateParentName("John Doe"));
  assert.ok(validateParentName("М"));
});

test("validateBulgarianPhone validates and normalizes BG mobile numbers", () => {
  assert.equal(validateBulgarianPhone("0888123456"), null);
  assert.equal(validateBulgarianPhone("0988123456"), null);
  assert.equal(validateBulgarianPhone("+359 888 123 456"), null);
  assert.equal(validateBulgarianPhone("0888-123-456"), null);
  assert.equal(validateBulgarianPhone("359888123456"), null);

  assert.ok(validateBulgarianPhone(""));
  assert.ok(validateBulgarianPhone("0788123456"));
  assert.ok(validateBulgarianPhone("12345"));
  assert.ok(validateBulgarianPhone("08881234567"));
});

test("validateGuardianPhone and normalizeGuardianPhone accept flexible and auto-retrieved chaperone phones", () => {
  // Common auto-retrieved format reported by user (+359 88 100040)
  assert.equal(validateGuardianPhone("+359 88 100040"), null);
  assert.equal(normalizeGuardianPhone("+359 88 100040"), "+35988100040");

  // Standard Bulgarian mobile numbers
  assert.equal(validateGuardianPhone("0888123456"), null);
  assert.equal(normalizeGuardianPhone("0888123456"), "0888123456");
  assert.equal(validateGuardianPhone("+359 888 123 456"), null);
  assert.equal(normalizeGuardianPhone("+359 888 123 456"), "0888123456");

  // International numbers
  assert.equal(validateGuardianPhone("+49 170 1234567"), null);
  assert.equal(normalizeGuardianPhone("+49 170 1234567"), "+491701234567");

  // Invalid formats
  assert.ok(validateGuardianPhone(""));
  assert.ok(validateGuardianPhone("abc1234567"));
  assert.ok(validateGuardianPhone("12345")); // too short (<7 digits)
  assert.ok(validateGuardianPhone("1234567890123456")); // too long (>15 digits)
});

test("validateBirthdateAndAge and isAtLeastAge enforce age boundaries", () => {
  const today = new Date("2026-10-14T12:00:00Z");

  // Age 15 in 2026 -> born in 2011
  assert.equal(isAtLeastAge("2011-05-10", 15, today), true);
  assert.equal(isAtLeastAge("2011-05-10", 16, today), false);

  // Student under 20
  assert.equal(isAtLeastAge("2006-10-14", 20, today), true);
  assert.equal(isAtLeastAge("2006-10-15", 20, today), false);

  assert.equal(validateBirthdateAndAge("2011-05-10"), null);

  // Age >= 20 rejected
  assert.ok(validateBirthdateAndAge("2005-01-01"));

  // Standalone travel requires 18+
  // Born 2009 is ~17 in 2026 -> rejected for standalone
  assert.ok(
    validateBirthdateAndAge("2009-05-10", { isStandaloneTravel: true }),
  );
  // Born 2008-01-01 is 18 in 2026 -> valid for standalone
  assert.equal(
    validateBirthdateAndAge("2008-01-01", { isStandaloneTravel: true }),
    null,
  );
});

test("formatCancellationTooltip strips machine brackets from cancellationReason", () => {
  const machineReason =
    "Заменен от Иван Иванов (1234) [ref:6b8b0a94-1a3b-4c28-98e3-0d31c4f52e39;bus:bus-1|Автобус 1;group:none|none]";
  assert.equal(
    formatCancellationTooltip(machineReason),
    "Заменен от Иван Иванов (1234)",
  );

  assert.equal(formatCancellationTooltip(null), "Заменен участник");
  assert.equal(
    formatCancellationTooltip("Обикновен отказ"),
    "Обикновен отказ",
  );
});
