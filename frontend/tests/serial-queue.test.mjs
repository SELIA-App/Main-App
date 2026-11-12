import assert from "node:assert/strict";
import test from "node:test";
import { createSerialQueue } from "../src/ui/lib/serialQueue.ts";

test("a job added while another runs waits for it to finish", async () => {
  const queue = createSerialQueue();
  const log = [];
  let release;
  const draft = queue.add(async () => {
    log.push("draft:start");
    await new Promise((r) => (release = r));
    log.push("draft:end");
  });
  const finish = queue.add(async () => {
    log.push("finish");
  });
  await Promise.resolve();
  assert.deepEqual(log, ["draft:start"]);
  release();
  await Promise.all([draft, finish]);
  assert.deepEqual(log, ["draft:start", "draft:end", "finish"]);
});

test("a failed job does not stop the next one and reports to its caller", async () => {
  const queue = createSerialQueue();
  const failing = queue.add(async () => {
    throw new Error("boom");
  });
  const next = queue.add(async () => "ok");
  await assert.rejects(failing, /boom/);
  assert.equal(await next, "ok");
});
