import type { AuditModule } from "@/core/entities";
import { getBackofficeModule } from "@/ui/lib/backofficeModules";
import { Badge } from "@/ui/components/ui/badge";
import { MODULE_LABELS } from "./auditLabels";

/** Participants' own registrations live under Събития, so they share its colour; the Schedule module has no backoffice entry yet. */
const accentOf = (module: AuditModule) =>
  getBackofficeModule(module === "self_service" || module === "schedule" ? "events" : module).accent;

/** A history entry's module as a chip in that module's colour. */
export function ModuleBadge({ module }: { module: AuditModule }) {
  return (
    <Badge
      data-accent={accentOf(module)}
      className="border-primary/30 bg-primary/15 text-primary"
    >
      {MODULE_LABELS[module]}
    </Badge>
  );
}
