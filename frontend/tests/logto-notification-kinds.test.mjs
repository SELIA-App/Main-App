import assert from "node:assert/strict";
import test from "node:test";
import { kindFilter } from "../src/ui/pages/system/logtoNotificationLabels.ts";

test("none or every kind ticked is no filter", () => {
  assert.deepEqual(kindFilter([]), {});
  assert.deepEqual(kindFilter(["email", "sms", "webhook"]), {});
});

test("kinds of one surface filter by it, or by the one handler", () => {
  assert.deepEqual(kindFilter(["email", "sms"]), { surface: "connector" });
  assert.deepEqual(kindFilter(["webhook"]), { surface: "hook" });
  assert.deepEqual(kindFilter(["email"]), { handler: ["email"] });
  assert.deepEqual(kindFilter(["sms"]), { handler: ["sms"] });
});

test("e-mail or SMS with webhooks names the known webhook handlers", () => {
  assert.deepEqual(kindFilter(["sms", "webhook"]), {
    handler: ["sms", "user-identity-sync", "user-backup", "user-name-sync"],
  });
});
