/** Returns a bearer access token for the API resource, or undefined if signed out. */
export type TokenProvider = () => Promise<string | undefined>;
