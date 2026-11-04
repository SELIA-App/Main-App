import type { TeamRole } from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/ui/tooltip";
import { roleAccent } from "@/ui/lib/roleAccent";

/** A role as a chip in its colour, its permissions on hover. */
export function RoleBadge({ role }: { role: TeamRole }) {
  const { accent, several } = roleAccent(role);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          data-accent={accent}
          tabIndex={0}
          className={
            several
              ? "border-primary bg-primary text-primary-foreground"
              : "border-primary/30 bg-primary/15 text-primary"
          }
        >
          {role.name}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{role.permissions.join(", ")}</TooltipContent>
    </Tooltip>
  );
}
