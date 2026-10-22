import { describe, expect, test } from "bun:test";
import {
  assertAuditAccess,
  GlobalAuditAccessError,
} from "../../../src/app/audit/auditAccess";
import type { Principal } from "../../../src/core";

const principal = (...scopes: string[]): Principal => ({
  type: "user",
  subject: "staff",
  scopes,
});

describe("assertAuditAccess", () => {
  test("system:admin reads the whole trail", () => {
    expect(() => assertAuditAccess(principal("system:admin"), undefined)).not.toThrow();
  });

  test("events:admin reads one event's trail", () => {
    expect(() => assertAuditAccess(principal("events:admin"), "event-1")).not.toThrow();
  });

  test("events:admin without an event filter is refused", () => {
    expect(() => assertAuditAccess(principal("events:admin"), undefined)).toThrow(
      GlobalAuditAccessError,
    );
  });
});
