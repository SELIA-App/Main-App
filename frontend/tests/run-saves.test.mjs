import assert from "node:assert/strict";
import test from "node:test";
import { runSaves } from "../src/ui/lib/runSaves.ts";

test("runs in order and goes on after a failure, reporting what failed", async () => {
  const ran = [];
  const refused = new Error("отказ");
  const failures = await runSaves([
    { label: "a", run: async () => ran.push("a") },
    {
      label: "b",
      run: async () => {
        ran.push("b");
        throw refused;
      },
    },
    { label: "c", run: async () => ran.push("c") },
  ]);
  assert.deepEqual(ran, ["a", "b", "c"]);
  assert.deepEqual(failures, [{ label: "b", error: refused }]);
});

test("each save starts after the previous one has finished", async () => {
  const log = [];
  await runSaves([
    {
      label: "slow",
      run: async () => {
        log.push("start");
        await new Promise((resolve) => setTimeout(resolve, 5));
        log.push("end");
      },
    },
    { label: "next", run: async () => log.push("next") },
  ]);
  assert.deepEqual(log, ["start", "end", "next"]);
});
