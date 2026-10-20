import { useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import {
  useDeleteEventCategory,
  useDeleteSubcategory,
  useSubcategories,
} from "@/application/categories";
import type { CategoryDto, SubcategoryDto } from "@/core/entities";
import { CategoryFormDialog } from "@/ui/components/admin/CategoryFormDialog";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { GradeGroupFormDialog } from "@/ui/components/admin/GradeGroupFormDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

/**
 * Event categories management. Every event owns its category configuration,
 * which is copied from its event type at creation time.
 */
export function EventCategoriesPage() {
  const { eventId } = useScopedEvent();
  const categories = useCategories(eventId || undefined);
  const remove = useDeleteEventCategory(eventId);
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<CategoryDto | null>(null);
  const [del, setDel] = useState<CategoryDto | null>(null);

  if (categories.isLoading) return <Skeleton className="h-40 w-full" />;

  const list = categories.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Категории за това събитие.
        </p>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Нова категория
        </Button>
      </div>

      {list.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Все още няма настроени категории за това събитие. Изберете „Нова категория“, за да добавите.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <EventCategoryCard
              key={c.id}
              category={c}
              onEdit={() => setEdit(c)}
              onDelete={() => setDel(c)}
            />
          ))}
        </div>
      )}

      <CategoryFormDialog open={createOpen} onOpenChange={setCreateOpen} eventId={eventId} />
      <CategoryFormDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        eventId={eventId}
        category={edit}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Изтриване на „${del?.name}“?`}
        description="Категорията и нейните възрастови групи ще бъдат изтрити от това събитие."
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
    </div>
  );
}

function EventCategoryCard({
  category,
  onEdit,
  onDelete,
}: {
  category: CategoryDto;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const groups = useSubcategories(category.id);
  const removeGroup = useDeleteSubcategory(category.id);
  const [createGroup, setCreateGroup] = useState(false);
  const [editGroup, setEditGroup] = useState<SubcategoryDto | null>(null);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">
          {category.name}
          {category.criteria?.length ? (
            <Badge className="ml-2 bg-brand-purple">оценяване</Badge>
          ) : null}
        </CardTitle>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>Редактирай</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCreateGroup(true)}>
              Добави възрастова група
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              Изтрий
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {groups.isLoading ? (
            <Skeleton className="h-5 w-24" />
          ) : (groups.data ?? []).length === 0 ? (
            <span className="text-sm text-muted-foreground">Няма възрастови групи</span>
          ) : (
            (groups.data ?? []).map((g) => (
              <button
                key={g.id}
                onClick={() => setEditGroup(g)}
                className="rounded-md"
                title="Редактиране на възрастовата група"
              >
                <Badge className="bg-secondary text-secondary-foreground hover:opacity-80">
                  {g.name}
                  {g.minGrade != null || g.maxGrade != null
                    ? ` (${g.minGrade ?? "?"}–${g.maxGrade ?? "?"})`
                    : ""}
                </Badge>
              </button>
            ))
          )}
        </div>

        <GradeGroupFormDialog
          open={createGroup}
          onOpenChange={setCreateGroup}
          categoryId={category.id}
        />
        <GradeGroupFormDialog
          open={editGroup !== null}
          onOpenChange={(o) => !o && setEditGroup(null)}
          categoryId={category.id}
          gradeGroup={editGroup}
          onDelete={() => {
            if (!editGroup) return;
            removeGroup.mutate(editGroup.id, {
              onSuccess: () => {
                toast.success("Възрастовата група е изтрита");
                setEditGroup(null);
              },
              onError: (e) =>
                toast.error(e instanceof Error ? e.message : "Неуспешно изтриване"),
            });
          }}
        />
      </CardContent>
    </Card>
  );
}
