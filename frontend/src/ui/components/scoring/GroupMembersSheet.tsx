import type { ScoringBoardGroupDto } from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";

/**
 * The members of a Participant group on the scoring board, opened from the
 * group's name: code, first name, subcategory and their marks. Everyone who
 * sees the board may open it.
 */
export function GroupMembersSheet({
  group,
  onOpenChange,
}: {
  group: ScoringBoardGroupDto | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={group !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{group?.name || "Група"}</SheetTitle>
          <SheetDescription>
            {group
              ? `${group.members.length} ${group.members.length === 1 ? "член" : "членове"}. Всички получават оценките на групата.`
              : null}
          </SheetDescription>
        </SheetHeader>
        <ul className="divide-y overflow-y-auto px-4 pb-4">
          {(group?.members ?? []).map((member) => (
            <li
              key={member.registrationId}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm"
            >
              <span className="font-mono font-medium tabular-nums">
                #{member.code}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {member.firstName ?? "—"}
              </span>
              {member.subcategoryName ? (
                <span className="text-xs text-muted-foreground">
                  {member.subcategoryName}
                </span>
              ) : null}
              {member.categoryLabelName ? (
                <Badge variant="outline">{member.categoryLabelName}</Badge>
              ) : null}
              {!member.willAttend ? (
                <Badge variant="neutral">Няма да дойде</Badge>
              ) : !member.attended ? (
                <Badge variant="warning">Не е пристигнал</Badge>
              ) : null}
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
