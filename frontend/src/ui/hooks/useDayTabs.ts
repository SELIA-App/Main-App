import { useState } from "react";
import { activeDayOf, todayInSofia } from "@/lib/scheduleFormat";

/** The selected day of a Schedule screen's day tabs; today is the default. */
export function useDayTabs(dates: string[]) {
  const [picked, setPicked] = useState<string | null>(null);
  return { active: activeDayOf(dates, picked, todayInSofia()), setActive: setPicked };
}
