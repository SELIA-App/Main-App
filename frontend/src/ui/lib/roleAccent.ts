import type { TeamRole } from "@/core/entities";
import { BACKOFFICE_MODULES, type BackofficeModule } from "./backofficeModules";

/**
 * A role's colour: its module's when all its permissions are of one module
 * (`scoring:jury` → Оценяване), solid graphite when they span several, as
 * „Организатор“ does.
 */
export function roleAccent(role: Pick<TeamRole, "permissions">): {
  accent: BackofficeModule["accent"];
  several: boolean;
} {
  const modules = new Set(role.permissions.map((p) => p.split(":")[0]));
  const only = modules.size === 1 ? [...modules][0] : undefined;
  const module = BACKOFFICE_MODULES.find((m) => m.id === only);
  return module
    ? { accent: module.accent, several: false }
    : { accent: "graphite", several: modules.size > 1 };
}
