import { useState } from "react";
import { ChevronRight, MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  useDeleteCategory,
  useDeleteSubcategory,
  useSubcategories,
} from "@/application/categories";
import {
  useDeleteEventType,
  useEventTypes,
  useTypeCategories,
} from "@/application/eventTypes";
import type { CategoryDto, EventTypeDto, SubcategoryDto } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { CategoryFormDialog } from "@/ui/components/admin/CategoryFormDialog";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { EventTypeFormDialog } from "@/ui/components/admin/EventTypeFormDialog";
import { GradeGroupFormDialog } from "@/ui/components/admin/GradeGroupFormDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Catalog as a 3-column master-detail: event types → categories → grade groups.
 * Selecting a column narrows the next; each column owns its own create/edit/
 * delete. The ownership hierarchy made spatial.
 */
export function EventTypesPage() {
  const [typeId, setTypeId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  return (
    <div>
      <PageHeader
        eyebrow="Платформа"
        title="Типове събития"
        description="Всеки тип събитие има свои категории, а всяка категория — възрастови групи. При регистрация се избира от тези типове."
      />

      <div className="grid min-h-[460px] gap-4 lg:grid-cols-3">
        <TypesColumn
          selectedId={typeId}
          onSelect={(id) => {
            setTypeId(id);
            setCategoryId(null);
          }}
        />
        <CategoriesColumn
          typeId={typeId}
          selectedId={categoryId}
          onSelect={setCategoryId}
        />
        <GradeGroupsColumn categoryId={categoryId} />
      </div>
    </div>
  );
}

// --- Column shell ------------------------------------------------------------

function Column({
  title,
  onAdd,
  children,
}: {
  title: string;
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <span className="font-extrabold">{title}</span>
        {onAdd ? (
          <Button variant="outline" size="sm" onClick={onAdd}>
            <Plus /> Добави
          </Button>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

function Row({
  active,
  onClick,
  title,
  meta,
  badge,
  chevron,
  onEdit,
  onDelete,
}: {
  active?: boolean;
  onClick?: () => void;
  title: string;
  meta?: string;
  badge?: React.ReactNode;
  chevron?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 border-b px-3 py-2.5 transition-colors last:border-b-0",
        active ? "bg-accent" : "hover:bg-accent/50",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span className="min-w-0 flex-1 truncate font-bold">{title}</span>
        {badge}
        {meta ? (
          <span className="shrink-0 text-xs font-semibold text-muted-foreground">
            {meta}
          </span>
        ) : null}
        {chevron ? (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        ) : null}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-7 shrink-0">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>Редактирай</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            Изтрий
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="p-4 text-sm text-muted-foreground">{children}</p>;
}

// --- Event types -------------------------------------------------------------

function TypesColumn({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const types = useEventTypes();
  const remove = useDeleteEventType();
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<EventTypeDto | null>(null);
  const [del, setDel] = useState<EventTypeDto | null>(null);

  return (
    <Column title="Типове събития" onAdd={() => setCreateOpen(true)}>
      {types.isLoading ? (
        <Hint>Зареждане…</Hint>
      ) : (types.data ?? []).length === 0 ? (
        <Hint>Все още няма типове събития.</Hint>
      ) : (
        (types.data ?? []).map((t) => (
          <Row
            key={t.id}
            active={selectedId === t.id}
            onClick={() => onSelect(t.id)}
            title={t.name}
            chevron
            onEdit={() => setEdit(t)}
            onDelete={() => setDel(t)}
          />
        ))
      )}

      <EventTypeFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EventTypeFormDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        eventType={edit}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Изтриване на „${del?.name}“?`}
        description="Ще бъдат изтрити типът, всички негови категории и възрастови групи."
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Типът е изтрит");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Неуспешно изтриване"),
          });
        }}
      />
    </Column>
  );
}

// --- Categories --------------------------------------------------------------

function CategoriesColumn({
  typeId,
  selectedId,
  onSelect,
}: {
  typeId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const categories = useTypeCategories(typeId ?? "");
  const remove = useDeleteCategory(typeId ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<CategoryDto | null>(null);
  const [del, setDel] = useState<CategoryDto | null>(null);

  if (!typeId) {
    return (
      <Column title="Категории">
        <Hint>Изберете тип събитие</Hint>
      </Column>
    );
  }

  return (
    <Column title="Категории" onAdd={() => setCreateOpen(true)}>
      {categories.isLoading ? (
        <Hint>Зареждане…</Hint>
      ) : (categories.data ?? []).length === 0 ? (
        <Hint>Все още няма категории.</Hint>
      ) : (
        (categories.data ?? []).map((c) => (
          <Row
            key={c.id}
            active={selectedId === c.id}
            onClick={() => onSelect(c.id)}
            title={c.name}
            badge={
              c.criteria?.length ? (
                <Badge variant="neutral" className="shrink-0">
                  оценяване
                </Badge>
              ) : undefined
            }
            chevron
            onEdit={() => setEdit(c)}
            onDelete={() => setDel(c)}
          />
        ))
      )}

      <CategoryFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        typeId={typeId}
      />
      <CategoryFormDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        typeId={typeId}
        category={edit}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Изтриване на „${del?.name}“?`}
        description="Ще бъдат изтрити категорията и нейните възрастови групи."
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Категорията е изтрита");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Неуспешно изтриване"),
          });
        }}
      />
    </Column>
  );
}

// --- Grade groups ------------------------------------------------------------

function GradeGroupsColumn({ categoryId }: { categoryId: string | null }) {
  const groups = useSubcategories(categoryId ?? undefined);
  const remove = useDeleteSubcategory(categoryId ?? "");
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<SubcategoryDto | null>(null);
  const [del, setDel] = useState<SubcategoryDto | null>(null);

  if (!categoryId) {
    return (
      <Column title="Възрастови групи">
        <Hint>Изберете категория</Hint>
      </Column>
    );
  }

  const range = (g: SubcategoryDto) => {
    if (g.minGrade == null && g.maxGrade == null) return undefined;
    return `${g.minGrade ?? "?"}–${g.maxGrade ?? "?"}`;
  };

  return (
    <Column title="Възрастови групи" onAdd={() => setCreateOpen(true)}>
      {groups.isLoading ? (
        <Hint>Зареждане…</Hint>
      ) : (groups.data ?? []).length === 0 ? (
        <Hint>Все още няма възрастови групи.</Hint>
      ) : (
        (groups.data ?? []).map((g) => (
          <Row
            key={g.id}
            title={g.name}
            meta={range(g)}
            onEdit={() => setEdit(g)}
            onDelete={() => setDel(g)}
          />
        ))
      )}

      <GradeGroupFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        categoryId={categoryId}
      />
      <GradeGroupFormDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        categoryId={categoryId}
        gradeGroup={edit}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Изтриване на „${del?.name}“?`}
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Възрастовата група е изтрита");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Неуспешно изтриване"),
          });
        }}
      />
    </Column>
  );
}
