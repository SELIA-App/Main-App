import { createMiddleware } from "hono/factory";
import { provisionParticipantFn } from "../../app/participant/provisionParticipantFn";
import type { LoggerService, ParticipantRepository } from "../../core";
import type { AppEnv } from "../types";

interface Dependencies {
  participantRepository: ParticipantRepository;
  loggerService: LoggerService;
}

/**
 * Lazy post-signup provisioning: on the first authenticated request from a user
 * principal, ensures a domain onboarding record exists (idempotent). Service
 * (M2M) principals are not participants and are skipped. Must run after the auth
 * middleware. Provisioning failures are logged but do not block the request.
 */
export function createProvisioningMiddleware(dependencies: Dependencies) {
  const { participantRepository, loggerService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    const principal = c.get("principal");

    if (principal?.type === "user") {
      try {
        await provisionParticipantFn(
          { subject: principal.subject },
          { participantRepository, loggerService },
        );
      } catch (error) {
        loggerService.error({
          message: "Participant provisioning failed",
          subject: principal.subject,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return next();
  });
}
