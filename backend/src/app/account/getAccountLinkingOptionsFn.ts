import type {
  AccountCenterDirectory,
  AccountLinkingOptions,
  LoggerService,
} from "../../core";

interface Dependencies {
  accountCenterDirectory: AccountCenterDirectory;
  loggerService: LoggerService;
}

/**
 * Resolves whether self-service social linking is available and which connectors
 * to offer, reading the Logto tenant config server-to-server. Exposed so the SPA
 * can gate its "linked accounts" UI without hitting Logto's non-CORS well-known
 * endpoints directly.
 */
export async function getAccountLinkingOptionsFn(
  dependencies: Dependencies,
): Promise<AccountLinkingOptions> {
  const { accountCenterDirectory, loggerService } = dependencies;

  loggerService.debug("Resolving account linking options from Logto");
  return accountCenterDirectory.getLinkingOptions();
}
