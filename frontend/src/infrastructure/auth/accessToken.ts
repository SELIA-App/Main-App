import { getSessionExpired, SessionExpiredError } from "./sessionExpiry.ts";

/** The SDK may return no token after a temporary network or Logto failure. */
export class TokenUnavailableError extends Error {
  constructor() {
    super("Не успяхме да получим достъп. Опитайте отново.");
    this.name = "TokenUnavailableError";
  }
}

type TokenGetter = (resource?: string) => Promise<string | undefined>;
type LockManager = Pick<LockManagerLike, "request">;

interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

/**
 * Logto memoizes token requests per resource, but all resources share one
 * rotating refresh token. Serialize them within this tab and, where Web Locks
 * are available, across tabs of the same origin.
 */
export function createAccessTokenRequester(
  getToken: TokenGetter,
  lockName: string,
  locks?: LockManager,
): (resource?: string) => Promise<string> {
  let queue: Promise<void> = Promise.resolve();

  return async (resource?: string) => {
    const request = async () => {
      if (getSessionExpired()) throw new SessionExpiredError();
      const token = await getToken(resource);
      if (getSessionExpired()) throw new SessionExpiredError();
      // A missing token must never turn into a backend request without a
      // bearer header: that would misclassify a transient Logto outage as 401.
      if (!token) throw new TokenUnavailableError();
      return token;
    };

    if (locks) {
      let acquired = false;
      try {
        return await locks.request(lockName, () => {
          acquired = true;
          return request();
        });
      } catch (error) {
        // The lock service itself can be unavailable in restricted browser
        // contexts. A failed token request inside the lock must still propagate.
        if (acquired) throw error;
      }
    }

    const result = queue.then(request);
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
