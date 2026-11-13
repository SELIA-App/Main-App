import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateWorkDeclaration,
  useDeleteWorkDeclaration,
  useUpdateWorkDeclaration,
  useWorkDeclarations,
} from "@/application/workDeclarations";
import type {
  WorkDeclarationInput,
  WorkDeclarationStatus,
  WorkDeclarationView,
} from "@/core/entities";
import { validityLabel } from "@/lib/workDeclarations";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { ModuleTabsList, ModuleTabsTrigger } from "@/ui/components/admin/ModuleTabs";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ViewportTable } from "@/ui/components/admin/ViewportTable";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { Tabs, TabsContent } from "@/ui/components/ui/tabs";
import { Textarea } from "@/ui/components/ui/textarea";
import { WorkDeclarationSignersTab, type SignersFilter } from "./WorkDeclarationSignersTab";

type Tab = "declarations" | "signers";

/**
 * „Служебни декларации“ (`system:admin`): the declarations people sign because
 * they work on our contests — jurors, the team, escorts — and who signed which
 * and when. They belong to no event and have nothing to do with taking part.
 */
export function WorkDeclarationsPage() {
  const [tab, setTab] = useState<Tab>("declarations");
  const [filter, setFilter] = useState<SignersFilter>({});

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Платформа"
        title="Служебни декларации"
        description="Декларациите, които подписват журитата, екипът и придружителите. Не са свързани с конкретно събитие, нито с участието."
      />
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <ModuleTabsList>
          <ModuleTabsTrigger value="declarations">Декларации</ModuleTabsTrigger>
          <ModuleTabsTrigger value="signers">Подписали</ModuleTabsTrigger>
        </ModuleTabsList>
        <TabsContent value="declarations" className="mt-4">
          <DeclarationsTab
            onShowSigners={(next) => {
              setFilter(next);
              setTab("signers");
            }}
          />
        </TabsContent>
        <TabsContent value="signers" className="mt-4">
          <WorkDeclarationSignersTab filter={filter} onFilterChange={setFilter} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const signedCount = (declaration: WorkDeclarationView) =>
  declaration.counts.valid + declaration.counts.expiringSoon + declaration.counts.expired;

function DeclarationsTab({
  onShowSigners,
}: {
  onShowSigners: (filter: SignersFilter) => void;
}) {
  const declarations = useWorkDeclarations();
  const update = useUpdateWorkDeclaration();
  const remove = useDeleteWorkDeclaration();
  /** The form: a declaration to edit, `"new"`, or closed. */
  const [editing, setEditing] = useState<WorkDeclarationView | "new" | null>(null);
  const [toDelete, setToDelete] = useState<WorkDeclarationView | null>(null);

  const all = declarations.data ?? [];
  const inUse = all.filter((d) => !d.archivedAt);
  const archived = all.filter((d) => d.archivedAt);

  const setArchived = async (declaration: WorkDeclarationView, value: boolean) => {
    try {
      await update.mutateAsync({ id: declaration.id, change: { archived: value } });
    } catch {
      return; // shown by the mutation
    }
    toast.success(
      value
        ? `„${declaration.name}“ е архивирана`
        : `„${declaration.name}“ е върната от архива`,
    );
  };

  const count = (
    declaration: WorkDeclarationView,
    status: WorkDeclarationStatus,
    value: number,
  ) =>
    value === 0 ? (
      <span className="text-muted-foreground">0</span>
    ) : (
      <button
        type="button"
        className="font-medium underline-offset-4 hover:underline"
        title="Покажи подписалите"
        onClick={() => onShowSigners({ declarationId: declaration.id, status })}
      >
        {value}
      </button>
    );

  const table = (rows: WorkDeclarationView[]) => (
    <ViewportTable>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Декларация</TableHead>
            <TableHead>Срок</TableHead>
            <TableHead className="text-right">Валидни</TableHead>
            <TableHead className="text-right">Изтичат скоро</TableHead>
            <TableHead className="text-right">Изтекли</TableHead>
            <TableHead className="text-right">Действия</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((declaration) => (
            <TableRow key={declaration.id}>
              <TableCell className="max-w-md whitespace-normal">
                <div className="font-medium">{declaration.name}</div>
                {declaration.description ? (
                  <div className="text-xs text-muted-foreground">
                    {declaration.description}
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="text-sm">
                {validityLabel(declaration.validityDays)}
              </TableCell>
              <TableCell className="text-right">
                {count(declaration, "valid", declaration.counts.valid)}
              </TableCell>
              <TableCell className="text-right">
                {count(declaration, "expiring_soon", declaration.counts.expiringSoon)}
              </TableCell>
              <TableCell className="text-right">
                {count(declaration, "expired", declaration.counts.expired)}
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Редакция на ${declaration.name}`}
                    title="Редактирай"
                    onClick={() => setEditing(declaration)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {declaration.archivedAt ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Върни ${declaration.name} от архива`}
                      title="Върни от архива"
                      disabled={update.isPending}
                      onClick={() => void setArchived(declaration, false)}
                    >
                      <ArchiveRestore className="h-4 w-4" />
                    </Button>
                  ) : signedCount(declaration) > 0 ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Архивирай ${declaration.name}`}
                      title="Архивирай"
                      disabled={update.isPending}
                      onClick={() => void setArchived(declaration, true)}
                    >
                      <Archive className="h-4 w-4" />
                    </Button>
                  ) : null}
                  {signedCount(declaration) === 0 ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Изтрий ${declaration.name}`}
                      title="Изтрий"
                      onClick={() => setToDelete(declaration)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ViewportTable>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          „Изтича скоро“ са подписите с 14 дни или по-малко до края на срока.
        </p>
        <Button onClick={() => setEditing("new")}>
          <Plus className="mr-2 h-4 w-4" /> Нова декларация
        </Button>
      </div>

      {declarations.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : declarations.isError ? (
        <p className="text-sm text-destructive" role="alert">
          Декларациите не могат да се заредят.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void declarations.refetch()}
          >
            Опитай отново
          </button>
        </p>
      ) : all.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Още няма декларации. Добавете първата с „Нова декларация“.
        </p>
      ) : (
        <>
          {inUse.length > 0 ? table(inUse) : null}
          {archived.length > 0 ? (
            <section className="space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                Архивирани <Badge variant="neutral">{archived.length}</Badge>
              </h2>
              <p className="text-sm text-muted-foreground">
                Не могат да се подписват. Подписите им остават в „Подписали“, но
                не се показват в екипите на събитията.
              </p>
              {table(archived)}
            </section>
          ) : null}
        </>
      )}

      <DeclarationFormDialog
        declaration={editing === "new" ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Изтриване на „${toDelete?.name ?? ""}“?`}
        description="Декларацията още не е подписвана и ще бъде изтрита."
        confirmLabel="Изтрий"
        loading={remove.isPending}
        onConfirm={() => {
          if (!toDelete) return;
          remove.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success("Декларацията е изтрита");
              setToDelete(null);
            },
          });
        }}
      />
    </div>
  );
}

/** Creates a declaration, or changes one (`declaration`). */
function DeclarationFormDialog({
  declaration,
  open,
  onClose,
}: {
  declaration: WorkDeclarationView | null;
  open: boolean;
  onClose: () => void;
}) {
  const create = useCreateWorkDeclaration();
  const update = useUpdateWorkDeclaration();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [days, setDays] = useState("");
  const [error, setError] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    setName(declaration?.name ?? "");
    setDescription(declaration?.description ?? "");
    setDays(declaration?.validityDays ? String(declaration.validityDays) : "");
    setError(null);
  }, [open, declaration]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDays = days.trim();
    const validityDays = trimmedDays === "" ? null : Number(trimmedDays);
    if (!name.trim()) {
      setError("Въведете име на декларацията.");
      return;
    }
    if (validityDays !== null && (!Number.isInteger(validityDays) || validityDays < 1)) {
      setError("Срокът е цял брой дни, поне 1. Оставете полето празно за безсрочна.");
      return;
    }
    const input: WorkDeclarationInput = {
      name: name.trim(),
      description: description.trim(),
      validityDays,
    };
    try {
      if (declaration) await update.mutateAsync({ id: declaration.id, change: input });
      else await create.mutateAsync(input);
    } catch {
      return; // shown by the mutation
    }
    toast.success(declaration ? "Декларацията е запазена" : "Декларацията е създадена");
    onClose();
  };

  const termChanged =
    declaration !== null &&
    signedCount(declaration) > 0 &&
    (days.trim() === "" ? null : Number(days.trim())) !== declaration.validityDays;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {declaration ? "Редакция на декларация" : "Нова декларация"}
          </DialogTitle>
          <DialogDescription>
            Декларацията важи за всички събития. Подписите се отбелязват в
            „Подписали“.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="space-y-4 py-2">
          {error ? (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="work-declaration-name">
              Име <span className="text-destructive">*</span>
            </Label>
            <Input
              id="work-declaration-name"
              placeholder="напр. Декларация за конфиденциалност"
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="work-declaration-description">Описание</Label>
            <Textarea
              id="work-declaration-description"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="work-declaration-days">Изтича след (дни)</Label>
            <Input
              id="work-declaration-days"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="Безсрочна"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Брои се от датата на подписване. Оставете празно, ако декларацията
              не изтича.
            </p>
            {termChanged ? (
              <p className="text-xs text-warning">
                Новият срок важи и за вече отбелязаните подписи.
              </p>
            ) : null}
          </div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Отказ
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Запазване..." : declaration ? "Запази" : "Създай"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
