import { useState } from "react";
import { useIsDesktop } from "@/ui/hooks/useIsDesktop";

export type ScheduleViewMode = "timeline" | "list";

/**
 * The timeline needs width, so phones and tablets always get the list; on a
 * desktop the timeline is the default.
 */
export function useScheduleViewMode() {
  const isDesktop = useIsDesktop();
  const [mode, setMode] = useState<ScheduleViewMode>("timeline");
  return { isDesktop, mode, setMode, timeline: isDesktop && mode === "timeline" };
}
