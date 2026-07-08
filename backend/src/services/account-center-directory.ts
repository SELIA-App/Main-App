import type { AccountCenterDirectory } from "../core";
import { env } from "../config/env";
import { createLogtoAccountCenterDirectory } from "../infrastructure/logto/account-center-directory";

export const accountCenterDirectory: AccountCenterDirectory =
  createLogtoAccountCenterDirectory({ endpoint: env.LOGTO_ENDPOINT });
