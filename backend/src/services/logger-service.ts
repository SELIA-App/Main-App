import type { LoggerService } from "../core";

/**
 * Structured logger: emits one JSON object per line (JSON Lines), suitable for
 * log aggregators. Every record carries `level`, `time` (ISO-8601), `service`,
 * and `pid`; a human message goes in `msg` and any structured fields are merged
 * in alongside it.
 *
 * Call styles supported (both already used across the codebase):
 *   loggerService.info("some message")
 *   loggerService.info({ message: "some message", requestId, status })
 *   loggerService.error("context", err)   // Error is serialized under `err`
 *
 * Level is filtered by the LOG_LEVEL env var (debug|info|warn|error, default
 * info). Errors/warnings go to stderr, everything else to stdout.
 *
 * Output format is controlled by LOG_FORMAT (json|pretty). Default: `pretty`
 * (colorized, human-readable) in local dev, `json` when NODE_ENV=production —
 * so aggregators get JSON in prod while developers get readable lines locally.
 */

type Level = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SERVICE = "registration";

const configuredLevel: Level = ((): Level => {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  return raw === "debug" || raw === "info" || raw === "warn" || raw === "error"
    ? raw
    : "info";
})();

const prettyOutput: boolean = ((): boolean => {
  const raw = process.env.LOG_FORMAT?.toLowerCase();
  if (raw === "pretty") return true;
  if (raw === "json") return false;
  // Default: readable in dev, JSON in production.
  return process.env.NODE_ENV !== "production";
})();

function serializeError(error: Error): Record<string, unknown> {
  return { name: error.name, message: error.message, stack: error.stack };
}

/** Fold the variadic args into a single structured record. */
function buildRecord(level: Level, args: unknown[]): Record<string, unknown> {
  const record: Record<string, unknown> = {
    level,
    time: new Date().toISOString(),
    service: SERVICE,
    pid: process.pid,
  };
  const extra: unknown[] = [];

  for (const arg of args) {
    if (typeof arg === "string") {
      if (record.msg === undefined) record.msg = arg;
      else extra.push(arg);
    } else if (arg instanceof Error) {
      record.err = serializeError(arg);
    } else if (arg !== null && typeof arg === "object") {
      const obj = arg as Record<string, unknown>;
      // Promote a `message` field to `msg` so { message, ...fields } logs read well.
      if (record.msg === undefined && typeof obj.message === "string") {
        record.msg = obj.message;
        for (const [key, value] of Object.entries(obj)) {
          if (key !== "message") record[key] = value;
        }
      } else {
        Object.assign(record, obj);
      }
    } else if (arg !== undefined) {
      extra.push(arg);
    }
  }

  if (extra.length > 0) record.extra = extra;
  return record;
}

/** JSON.stringify that tolerates circular refs, Errors, and BigInt. */
function safeStringify(record: Record<string, unknown>): string {
  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(record, (_key, value) => {
      if (value instanceof Error) return serializeError(value);
      if (typeof value === "bigint") return value.toString();
      if (value !== null && typeof value === "object") {
        if (seen.has(value)) return "[Circular]";
        seen.add(value);
      }
      return value;
    });
  } catch {
    return JSON.stringify({
      level: record.level,
      time: record.time,
      service: SERVICE,
      pid: process.pid,
      msg: "Failed to serialize log record",
    });
  }
}

// --- Pretty (human-readable) rendering for local dev -------------------------

const RESET = "\x1b[0m";
const LEVEL_COLOR: Record<Level, string> = {
  debug: "\x1b[90m", // grey
  info: "\x1b[36m", // cyan
  warn: "\x1b[33m", // yellow
  error: "\x1b[31m", // red
};
const DIM = "\x1b[2m";

/** These are rendered positionally (or via color), not as key=value pairs. */
const PRETTY_OMIT = new Set(["level", "time", "service", "pid", "msg", "err"]);

function paint(text: string, color: string, useColor: boolean): string {
  return useColor ? `${color}${text}${RESET}` : text;
}

function renderValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** `HH:MM:SS.mmm LEVEL msg  key=value …` with per-level color when on a TTY. */
function formatPretty(
  record: Record<string, unknown>,
  isTty: boolean,
): string {
  const level = record.level as Level;
  const time = typeof record.time === "string" ? record.time.slice(11, 23) : "";
  const label = paint(level.toUpperCase().padEnd(5), LEVEL_COLOR[level], isTty);
  const msg = record.msg === undefined ? "" : String(record.msg);

  const fields = Object.entries(record)
    .filter(([key]) => !PRETTY_OMIT.has(key))
    .map(([key, value]) => `${paint(key, DIM, isTty)}=${renderValue(value)}`)
    .join(" ");

  let line = `${paint(time, DIM, isTty)} ${label} ${msg}`;
  if (fields) line += `  ${fields}`;
  if (record.err && typeof record.err === "object") {
    const err = record.err as { message?: unknown; stack?: unknown };
    line += `\n${paint(String(err.stack ?? err.message ?? ""), LEVEL_COLOR.error, isTty)}`;
  }
  return line;
}

function emit(level: Level, args: unknown[]): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[configuredLevel]) return;

  const record = buildRecord(level, args);
  const toStderr = level === "error" || level === "warn";
  const stream = toStderr ? process.stderr : process.stdout;

  const line = prettyOutput
    ? formatPretty(record, Boolean(stream.isTTY))
    : safeStringify(record);

  stream.write(line + "\n");
}

export const loggerService: LoggerService = {
  debug: (...args: unknown[]) => emit("debug", args),
  info: (...args: unknown[]) => emit("info", args),
  warn: (...args: unknown[]) => emit("warn", args),
  error: (...args: unknown[]) => emit("error", args),
};
