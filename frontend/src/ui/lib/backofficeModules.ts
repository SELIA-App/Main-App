import { BedDouble, Gavel, ShieldCheck } from "lucide-react";
import type { Principal } from "@/core/entities";
import { canAccessScoring, isAdmin } from "@/application/me";
import { canSeeAccommodation } from "@/ui/components/accommodation/scopes";

export const BACKOFFICE_MODULES = [
  {
    id: "admin",
    label: "Административен панел",
    shortLabel: "Админ",
    description: "Събития, участници и настройки.",
    to: "/admin",
    icon: ShieldCheck,
    canAccess: isAdmin,
  },
  {
    id: "accommodation",
    label: "Настаняване и логистика",
    shortLabel: "Настаняване и логистика",
    description: "Хотели, автобуси и оперативна работа.",
    to: "/accommodation",
    icon: BedDouble,
    canAccess: canSeeAccommodation,
  },
  {
    id: "scoring",
    label: "Оценяване",
    shortLabel: "Оценяване",
    description: "Оценяване на разпределените участници.",
    to: "/scoring",
    icon: Gavel,
    canAccess: canAccessScoring,
  },
] as const;

export type BackofficeModuleId = (typeof BACKOFFICE_MODULES)[number]["id"];

export function getAccessibleBackofficeModules(
  principal: Principal | undefined,
) {
  return BACKOFFICE_MODULES.filter((module) => module.canAccess(principal));
}

export function hasBackofficeAccess(principal: Principal | undefined): boolean {
  return getAccessibleBackofficeModules(principal).length > 0;
}
