/** Operational permissions requested by the backoffice. */
export const STAFF_PERMISSIONS = [
  "events:admin",
  "events:delete",
  "system:admin",
  "accommodation:admin",
  "accommodation:rooms",
  "accommodation:arrivals",
  "logistics:admin",
  "logistics:boarding",
  "scoring:admin",
  "scoring:jury",
  "scoring:coordinator",
  "scoring:turn-in",
  "scoring:certificates",
  "schedule:admin",
] as const;
