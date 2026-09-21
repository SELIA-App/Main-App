import { describe, expect, test } from "bun:test";
import { mapConcurrent } from "../../../src/app/shared/mapConcurrent";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((fulfill) => {
    resolve = fulfill;
  });
  return { promise, resolve };
}

describe("mapConcurrent", () => {
  test("maps every item and passes its original index", async () => {
    const seen: Array<[string, number]> = [];
    const result = await mapConcurrent(
      ["a", "b", "c"],
      2,
      async (item, index) => {
        seen.push([item, index]);
        return `${index}:${item}`;
      },
    );

    expect(result).toEqual(["0:a", "1:b", "2:c"]);
    expect(seen).toEqual([["a", 0], ["b", 1], ["c", 2]]);
  });

  test("preserves input order when operations finish out of order", async () => {
    const operations = [
      deferred<number>(),
      deferred<number>(),
      deferred<number>(),
    ];
    const result = mapConcurrent([0, 1, 2], 3, async (_item, index) =>
      operations[index]!.promise,
    );

    operations[2]!.resolve(20);
    operations[1]!.resolve(10);
    operations[0]!.resolve(0);
    expect(await result).toEqual([0, 10, 20]);
  });

  test("never exceeds the configured concurrency limit", async () => {
    const gate = deferred<void>();
    const started: number[] = [];
    let inFlight = 0;
    let peak = 0;
    const result = mapConcurrent([0, 1, 2, 3, 4], 2, async (item) => {
      started.push(item);
      inFlight++;
      peak = Math.max(peak, inFlight);
      await gate.promise;
      inFlight--;
      return item;
    });

    expect(started).toEqual([0, 1]);
    gate.resolve();
    expect(await result).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(2);
  });

  test("a limit of one runs operations sequentially", async () => {
    const first = deferred<number>();
    const started: number[] = [];
    const result = mapConcurrent([0, 1, 2], 1, async (item) => {
      started.push(item);
      return item === 0 ? first.promise : item;
    });

    expect(started).toEqual([0]);
    first.resolve(0);
    expect(await result).toEqual([0, 1, 2]);
    expect(started).toEqual([0, 1, 2]);
  });

  test("a limit above the item count starts only one call per item", async () => {
    const gate = deferred<void>();
    const started: number[] = [];
    const result = mapConcurrent([1, 2], 15, async (item) => {
      started.push(item);
      await gate.promise;
      return item * 2;
    });

    expect(started).toEqual([1, 2]);
    gate.resolve();
    expect(await result).toEqual([2, 4]);
    expect(started).toHaveLength(2);
  });

  test("an empty input returns an empty result without calling the mapper", async () => {
    let calls = 0;
    expect(
      await mapConcurrent([], 2, async () => {
        calls++;
        return 1;
      }),
    ).toEqual([]);
    expect(calls).toBe(0);
  });

  test.each([0, -1])("rejects non-positive limit %s", async (limit) => {
    await expect(
      mapConcurrent([1], limit, async (item) => item),
    ).rejects.toBeInstanceOf(RangeError);
  });

  test.each([1.5, NaN, Infinity])("rejects non-integer limit %s", async (limit) => {
    await expect(
      mapConcurrent([1], limit, async (item) => item),
    ).rejects.toBeInstanceOf(RangeError);
  });

  test("propagates a mapper error and starts no further work", async () => {
    const first = deferred<number>();
    const failure = new Error("lookup failed");
    const started: number[] = [];
    const result = mapConcurrent([0, 1, 2, 3], 2, async (item) => {
      started.push(item);
      if (item === 0) return first.promise;
      if (item === 1) throw failure;
      return item;
    });

    await expect(result).rejects.toBe(failure);
    first.resolve(0);
    await first.promise;
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
  });
});
