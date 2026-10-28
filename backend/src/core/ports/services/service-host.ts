import type { AccountCenterDirectory } from "./account-center-directory";
import type { DatabaseService } from "./database-service";
import type { LoggerService } from "./logger-service";
import type { LogtoNotificationLog } from "./logto-notification-log";
import type { ParticipantDirectory } from "./participant-directory";
import type { RateLimitService } from "./rate-limit-service";
import type { TokenVerifier } from "./token-verifier";

export interface ServiceHost {
  getDatabaseService: () => DatabaseService;
  getLoggerService: () => LoggerService;
  getRateLimitService: () => RateLimitService;
  getTokenVerifier: () => TokenVerifier;
  getParticipantDirectory: () => ParticipantDirectory;
  getAccountCenterDirectory: () => AccountCenterDirectory;
  getLogtoNotificationLog: () => LogtoNotificationLog;
}
