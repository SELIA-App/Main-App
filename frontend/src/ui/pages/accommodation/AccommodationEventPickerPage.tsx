import { useSearch } from "@tanstack/react-router";
import { canSeeAccommodation } from "@/ui/components/accommodation/scopes";
import { ModuleEventPickerPage } from "@/ui/pages/ModuleEventPickerPage";

/** The shared event picker; `?pick` lists the events even with one remembered. */
export function AccommodationEventPickerPage() {
  const { pick } = useSearch({ strict: false }) as { pick?: boolean };
  return (
    <ModuleEventPickerPage
      moduleId="accommodation"
      canEnter={canSeeAccommodation}
      forcePick={pick}
    />
  );
}
