import { useMemo, useState, type ReactNode } from "react";
import type { GrantableRole, RoleChange, TeamRole } from "@/core/entities";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { roleAccent } from "@/ui/lib/roleAccent";

export interface RolesSheetPerson {
  subject: string;
  name: string;
  /** The roles of ours they hold now. */
  roles: TeamRole[];
}

/**
 * Gives and takes a person's roles of ours, in the side panel (ADR 0010).
 * Used on a Team member's row and on „Потребители с роли“; the caller decides
 * which roles are `grantable`. One's own roles are read-only, and taking every
 * role is confirmed first.
 */
export function RolesSheet({
  person,
  roles,
  own,
  saving,
  onSave,
  onClose,
  notice,
}: {
  person: RolesSheetPerson | null;
  roles: {
    data: GrantableRole[] | undefined;
    isLoading: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  /** The person is the signed-in user. */
  own: boolean;
  saving: boolean;
  onSave: (change: RoleChange) => void;
  onClose: () => void;
  /** A page's own warning about the chosen roles. */
  notice?: (chosen: ReadonlySet<string>) => ReactNode;
}) {
  return (
    <Sheet open={person !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {person ? (
          <RolesForm
            key={person.subject}
            person={person}
            roles={roles}
            own={own}
            saving={saving}
            onSave={onSave}
            onClose={onClose}
            notice={notice}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function RolesForm({
  person,
  roles,
  own,
  saving,
  onSave,
  onClose,
  notice,
}: Omit<Parameters<typeof RolesSheet>[0], "person"> & { person: RolesSheetPerson }) {
  const initial = useMemo(() => new Set(person.roles.map((r) => r.id)), [person]);
  const [chosen, setChosen] = useState<Set<string>>(initial);
  const [confirmNone, setConfirmNone] = useState(false);
  // Roles the caller may not change are listed only when the person has them.
  const shown = (roles.data ?? []).filter(
    (role) => role.grantable || initial.has(role.id),
  );
  const ref = ({ id, name }: GrantableRole) => ({ id, name });
  const change: RoleChange = {
    add: shown.filter((r) => chosen.has(r.id) && !initial.has(r.id)).map(ref),
    remove: shown.filter((r) => !chosen.has(r.id) && initial.has(r.id)).map(ref),
  };
  const changed = change.add.length + change.remove.length > 0;

  const toggle = (id: string, checked: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <SheetHeader>
        <SheetTitle>Роли на {person.name}</SheetTitle>
        <SheetDescription>
          {own
            ? "Собствените си роли не можете да променяте. Помолете друг организатор."
            : "Ролите важат за всички събития, не само за това. Промяната започва да действа, след като човекът излезе от профила си и влезе отново."}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-3 px-4">
        <RoleChecklist
          roles={roles}
          shown={shown}
          chosen={chosen}
          readOnly={own}
          saving={saving}
          onToggle={toggle}
        />
        {notice?.(chosen)}
      </div>
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-background">
        <Button variant="secondary" onClick={onClose}>
          {own ? "Затвори" : "Отказ"}
        </Button>
        {own ? null : (
          <Button
            disabled={!changed || saving || !roles.data}
            onClick={() =>
              chosen.size === 0 ? setConfirmNone(true) : onSave(change)
            }
          >
            Запази
          </Button>
        )}
      </SheetFooter>
      <ConfirmDialog
        open={confirmNone}
        onOpenChange={setConfirmNone}
        title={`Без роли за ${person.name}?`}
        description="Човекът ще остане без достъп до бекофиса."
        confirmLabel="Махни ролите"
        loading={saving}
        onConfirm={() => {
          setConfirmNone(false);
          onSave(change);
        }}
      />
    </>
  );
}

/**
 * Our roles as checkboxes, each with its permissions. A role the caller may
 * not change stays greyed out.
 */
export function RoleChecklist({
  roles,
  shown,
  chosen,
  readOnly,
  saving,
  onToggle,
}: {
  roles: { isLoading: boolean; isError: boolean; refetch: () => unknown };
  /** The roles to list. */
  shown: GrantableRole[];
  chosen: ReadonlySet<string>;
  /** None may be changed: one's own account. */
  readOnly: boolean;
  saving: boolean;
  onToggle: (id: string, checked: boolean) => void;
}) {
  if (roles.isLoading) return <Skeleton className="h-48 w-full" />;
  if (roles.isError) {
    return (
      <p className="text-sm text-destructive" role="alert">
        Ролите не могат да се заредят.{" "}
        <button type="button" className="underline" onClick={() => void roles.refetch()}>
          Опитай отново
        </button>
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {shown.map((role) => {
        const editable = role.grantable && !readOnly;
        const { accent, several } = roleAccent(role);
        return (
          <li key={role.id}>
            <label
              className={`flex min-h-11 items-start gap-2 rounded-md px-1 py-1.5 text-sm ${editable ? "cursor-pointer" : "opacity-60"}`}
            >
              <Checkbox
                className="mt-0.5"
                checked={chosen.has(role.id)}
                disabled={!editable || saving}
                onCheckedChange={(checked) => onToggle(role.id, checked === true)}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-medium">
                  <span
                    data-accent={accent}
                    aria-hidden
                    className={`size-2.5 shrink-0 rounded-full ${several ? "bg-primary" : "bg-primary/60"}`}
                  />
                  {role.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {role.grantable
                    ? role.permissions.join(", ")
                    : "Нямате право да променяте тази роля"}
                </span>
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
