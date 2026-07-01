import { LoggerService } from "../core";

export const loggerService: LoggerService = {
  info(...args: any[]) {
    console.info(...args);
  },
  warn(...args: any[]) {
    console.warn(...args);
  },
  error(...args: any[]) {
    console.error(...args);
  },
  debug(...args: any[]) {
    console.debug(...args);
  },
};
