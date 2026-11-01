import type { AuditModule } from "@/core/entities";
import { getBackofficeModule } from "@/ui/lib/backofficeModules";
import { Badge } from "@/ui/components/ui/badge";
import { MODULE_LABELS } from "./auditLabels";

/**
 * Participants' own writes belong to no backoffice module, so they get a
 * colour no module uses.
 */
const accentOf = (module: AuditModule) =>
  module === "self_service" ? "fuchsia" : getBackofficeModule(module).accent;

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
