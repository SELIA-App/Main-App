import { useState } from "react";

export type JuryGrouping = "category" | "judge";

const GROUPING_KEY = "scoring.juryGrouping";

/** By category or by person, remembered on this device. */
export function useJuryGrouping() {
  const [grouping, setGrouping] = useState<JuryGrouping>(() => {
    try {
      return localStorage.getItem(GROUPING_KEY) === "judge" ? "judge" : "category";
    } catch {
      return "category";
    }
  });
  return {
    grouping,
    setGrouping: (next: JuryGrouping) => {
      setGrouping(next);
      try {
        localStorage.setItem(GROUPING_KEY, next);
      } catch {
        // Not remembered; the choice still applies now.
      }
    },
  };
}
