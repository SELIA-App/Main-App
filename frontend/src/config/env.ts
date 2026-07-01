function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(`Missing required env var ${name}. See .env.example.`);
  }
  return value;
}

export const env = {
  logtoEndpoint: required(
    import.meta.env.VITE_LOGTO_ENDPOINT,
    "VITE_LOGTO_ENDPOINT",
  ),
  logtoAppId: required(import.meta.env.VITE_LOGTO_APP_ID, "VITE_LOGTO_APP_ID"),
  apiResource: required(
    import.meta.env.VITE_LOGTO_API_RESOURCE,
    "VITE_LOGTO_API_RESOURCE",
  ),
};
