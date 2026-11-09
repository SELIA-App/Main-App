export interface SaveTask {
  /** Names what failed for the person saving. */
  label: string;
  run: () => Promise<unknown>;
}

/**
 * Runs the saves one after another. A failure does not stop the rest, so one
 * refused change does not hold back the others. Returns what failed.
 */
export async function runSaves(
  tasks: readonly SaveTask[],
): Promise<{ label: string; error: unknown }[]> {
  const failures: { label: string; error: unknown }[] = [];
  for (const task of tasks) {
    try {
      await task.run();
    } catch (error) {
      failures.push({ label: task.label, error });
    }
  }
  return failures;
}
