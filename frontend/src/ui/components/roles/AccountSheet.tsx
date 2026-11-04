import { useMemo, useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import {
  teamMemberName,
  type AccountNames,
  type GrantableRole,
  type RoleChange,
  type RoleHolder,
} from "@/core/entities";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { RoleBadge } from "@/ui/components/roles/RoleBadge";
import { RoleChecklist } from "@/ui/components/roles/RolesSheet";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";

export type AccountSheetMode = "view" | "edit";

/** What the edit form changes; a part left out did not change. */
export interface AccountEdit {
  names?: AccountNames;
  roles?: RoleChange;
}

interface Props {
  account: RoleHolder | null;
  mode: AccountSheetMode;
  onModeChange: (mode: AccountSheetMode) => void;
  roles: {
    data: GrantableRole[] | undefined;
    isLoading: boolean;
    isError: boolean;
    refetch: () => unknown;
  };
  /** The account is the signed-in user's: their roles are read-only. */
  own: boolean;
  saving: boolean;
  onSave: (edit: AccountEdit) => void;
  onClose: () => void;
}

/**
 * An account on „Потребители с роли“, in the side panel: its profile and
 * roles to look at, or its two names and roles to change (ADR 0010).
 */
export function AccountSheet(props: Props) {
  const { account, mode, onClose } = props;
  return (
    <Sheet open={account !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="w-full overflow-y-auto outline-none sm:max-w-md"
        // Focus the panel itself: on its first focusable element, a role chip,
        // the tooltip would open as if hovered.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {account ? (
          mode === "view" ? (
            <AccountView {...props} account={account} />
          ) : (
            <AccountForm key={account.subject} {...props} account={account} />
          )
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AccountView({ account, onModeChange, onClose }: Props & { account: RoleHolder }) {
  const fields: [string, ReactNode][] = [
    ["Собствено име", account.givenName],
    ["Фамилия", account.familyName],
    ["Имейл", account.email],
    [
      "Телефон",
      account.phone ? (
        <a key="phone" href={`tel:${account.phone}`} className="hover:underline">
          {account.phone}
        </a>
      ) : null,
    ],
    ["Logto ID", <span key="id" className="select-all font-mono text-xs">{account.subject}</span>],
  ];
  return (
    <>
      <SheetHeader>
        <SheetTitle>{teamMemberName(account)}</SheetTitle>
        <SheetDescription>Профилът и ролите в бекофиса.</SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-5 px-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {fields.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Роли</h3>
          {account.roles.length === 0 ? (
            <p className="text-sm text-muted-foreground">Няма роли.</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {account.roles.map((role) => (
                <RoleBadge key={role.id} role={role} />
              ))}
            </div>
          )}
        </div>
      </div>
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-background">
        <Button variant="secondary" onClick={onClose}>
          Затвори
        </Button>
        <Button onClick={() => onModeChange("edit")}>
          <Pencil className="mr-2 h-4 w-4" /> Редактирай
        </Button>
      </SheetFooter>
    </>
  );
}

/** The two names as stored, or split from the display name when there are none. */
function namesOf(account: RoleHolder): AccountNames {
  if (account.givenName || account.familyName) {
    return { givenName: account.givenName ?? "", familyName: account.familyName ?? "" };
  }
  const [givenName = "", ...rest] = (account.name ?? "").trim().split(/\s+/);
  return { givenName, familyName: rest.join(" ") };
}

function AccountForm({
  account,
  roles,
  own,
  saving,
  onSave,
  onClose,
}: Props & { account: RoleHolder }) {
  const initialNames = useMemo(() => namesOf(account), [account]);
  const initialRoles = useMemo(() => new Set(account.roles.map((r) => r.id)), [account]);
  const [names, setNames] = useState(initialNames);
  const [chosen, setChosen] = useState<Set<string>>(initialRoles);
  const [confirmNone, setConfirmNone] = useState(false);

  // Roles the caller may not change are listed only when the account has them.
  const shown = (roles.data ?? []).filter(
    (role) => role.grantable || initialRoles.has(role.id),
  );
  const ref = ({ id, name }: GrantableRole) => ({ id, name });
  const roleChange: RoleChange = {
    add: shown.filter((r) => chosen.has(r.id) && !initialRoles.has(r.id)).map(ref),
    remove: shown.filter((r) => !chosen.has(r.id) && initialRoles.has(r.id)).map(ref),
  };
  const rolesChanged = !own && roleChange.add.length + roleChange.remove.length > 0;
  const trimmed = { givenName: names.givenName.trim(), familyName: names.familyName.trim() };
  const namesChanged =
    trimmed.givenName !== initialNames.givenName.trim() ||
    trimmed.familyName !== initialNames.familyName.trim();
  const namesValid = Boolean(trimmed.givenName && trimmed.familyName);

  const edit: AccountEdit = {
    ...(namesChanged ? { names: trimmed } : {}),
    ...(rolesChanged ? { roles: roleChange } : {}),
  };
  const save = () =>
    rolesChanged && chosen.size === 0 ? setConfirmNone(true) : onSave(edit);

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
        <SheetTitle>Редакция на {teamMemberName(account)}</SheetTitle>
        <SheetDescription>
          {own
            ? "Собствените си роли не можете да променяте. Помолете друг организатор."
            : "Ролите важат за всички събития. Промяната започва да действа, след като човекът излезе от профила си и влезе отново."}
        </SheetDescription>
      </SheetHeader>
      <form
        id="account-form"
        className="flex flex-1 flex-col gap-5 px-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (namesValid && (namesChanged || rolesChanged) && !saving) save();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["givenName", "Собствено име"],
              ["familyName", "Фамилия"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`account-${key}`}>{label}</Label>
              <Input
                id={`account-${key}`}
                value={names[key]}
                disabled={saving}
                maxLength={100}
                aria-invalid={!names[key].trim() || undefined}
                onChange={(e) => setNames((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Роли</h3>
          <RoleChecklist
            roles={roles}
            shown={shown}
            chosen={chosen}
            readOnly={own}
            saving={saving}
            onToggle={toggle}
          />
        </div>
      </form>
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-background">
        <Button variant="secondary" onClick={onClose}>
          Отказ
        </Button>
        <Button
          type="submit"
          form="account-form"
          disabled={!namesValid || !(namesChanged || rolesChanged) || saving || !roles.data}
        >
          Запази
        </Button>
      </SheetFooter>
      <ConfirmDialog
        open={confirmNone}
        onOpenChange={setConfirmNone}
        title={`Без роли за ${teamMemberName(account)}?`}
        description="Човекът ще остане без достъп до бекофиса."
        confirmLabel="Махни ролите"
        loading={saving}
        onConfirm={() => {
          setConfirmNone(false);
          onSave(edit);
        }}
      />
    </>
  );
}
