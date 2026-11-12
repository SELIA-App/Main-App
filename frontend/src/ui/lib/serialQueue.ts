/**
 * Runs async jobs strictly one after another, in the order they were added, so
 * a later request never overtakes an earlier one still in flight. A failed job
 * does not stop the ones after it; its error goes to whoever added it.
 */
export function createSerialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    add<T>(job: () => Promise<T>): Promise<T> {
      const result = tail.then(job, job);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}
