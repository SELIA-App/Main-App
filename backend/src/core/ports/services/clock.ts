/** The current time, injectable so time-dependent rules (Schedule marks) are testable. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
