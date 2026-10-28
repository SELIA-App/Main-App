import type { ServiceHost } from "../core";
import { accountCenterDirectory } from "./account-center-directory";
import { databaseService } from "./database-service";
import { loggerService } from "./logger-service";
import { logtoNotificationLog } from "./logto-notification-log";
import { participantDirectory } from "./participant-directory";
import { rateLimitService } from "./rate-limit-service";
import { tokenVerifier } from "./token-verifier";

export const serviceHost: ServiceHost = {
  getDatabaseService() {
    return databaseService;
  },
  getLoggerService() {
    return loggerService;
  },
  getRateLimitService() {
    return rateLimitService;
  },
  getTokenVerifier() {
    return tokenVerifier;
  },
  getParticipantDirectory() {
    return participantDirectory;
  },
  getAccountCenterDirectory() {
    return accountCenterDirectory;
  },
  getLogtoNotificationLog() {
    return logtoNotificationLog;
  },
};
