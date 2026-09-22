import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import {
  useCopyDefaultCategories,
  useDeleteEventCategory,
  useDeleteSubcategory,
  useEventOwnedCategories,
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
 * Per-event categories. An event either uses its type's default templates
 * (read-only here — edit under Defaults) or is "customized" with its own
 * categories + grade groups. "Customize" copies the defaults in as a starting
 * point.
 */
export function EventCategoriesPage() {
  const { eventId, event } = useScopedEvent();
  const owned = useEventOwnedCategories(eventId || undefined);
  const resolved = useCategories(eventId || undefined);
  const copyDefaults = useCopyDefaultCategories(eventId);

  if (owned.isLoading) return <Skeleton className="h-40 w-full" />;

  const isCustomized = (owned.data ?? []).length > 0;

  if (!isCustomized) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Using type defaults</p>
              <p className="text-sm text-muted-foreground">
                This event shows the categories from its type. Customize to edit
                them for this event only.
              </p>
            </div>
            <Button
              disabled={!event?.eventTypeId || copyDefaults.isPending}
              onClick={() =>
                copyDefaults.mutate(undefined, {
                  onSuccess: () => toast.success("Categories customized for this event"),
                  onError: (e) =>
                    toast.error(e instanceof Error ? e.message : "Failed"),
                })
              }
            >
              {copyDefaults.isPending ? "Copying…" : "Customize for this event"}
            </Button>
          </CardContent>
        </Card>

        {!event?.eventTypeId ? (
          <p className="text-sm text-muted-foreground">
            This event has no type, so there are no default categories. Assign a
            type in Settings, or customize to add categories directly.
          </p>
        ) : resolved.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (resolved.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This event's type has no categories yet — manage them under{" "}
            <Link to="/admin/catalog" className="text-primary hover:underline">
              Defaults
            </Link>
            .
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(resolved.data ?? []).map((c) => (
              <DefaultCategoryCard key={c.id} category={c} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return <CustomizedCategories eventId={eventId} categories={owned.data ?? []} />;
}

function DefaultCategoryCard({ category }: { category: CategoryDto }) {
  const groups = useSubcategories(category.id);
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{category.name}</CardTitle>
        {category.scoreTemplate ? (
          <Badge className="bg-brand-purple">scored</Badge>
        ) : null}
      </CardHeader>
      <CardContent>
        <GroupBadges groups={groups.data} loading={groups.isLoading} />
      </CardContent>
    </Card>
  );
}

function CustomizedCategories({
  eventId,
  categories,
}: {
  eventId: string;
  categories: CategoryDto[];
}) {
  const remove = useDeleteEventCategory(eventId);
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<CategoryDto | null>(null);
  const [del, setDel] = useState<CategoryDto | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Customized for this event.
        </p>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New category
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {categories.map((c) => (
          <EventCategoryCard
            key={c.id}
            category={c}
            onEdit={() => setEdit(c)}
            onDelete={() => setDel(c)}
          />
        ))}
      </div>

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
        title={`Delete “${del?.name}”?`}
        description="Deletes the category and its grade groups from this event."
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Category deleted");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Delete failed"),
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
          {category.scoreTemplate ? (
            <Badge className="ml-2 bg-brand-purple">scored</Badge>
          ) : null}
        </CardTitle>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCreateGroup(true)}>
              Add grade group
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-1.5">
          {groups.isLoading ? (
            <Skeleton className="h-5 w-24" />
          ) : (groups.data ?? []).length === 0 ? (
            <span className="text-sm text-muted-foreground">No grade groups</span>
          ) : (
            (groups.data ?? []).map((g) => (
              <button
                key={g.id}
                onClick={() => setEditGroup(g)}
                className="rounded-md"
                title="Edit grade group"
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
        />
        {editGroup ? (
          <button
            type="button"
            disabled={removeGroup.isPending}
            onClick={() =>
              removeGroup.mutate(editGroup.id, {
                onSuccess: () => {
                  toast.success("Grade group deleted");
                  setEditGroup(null);
                },
              })
            }
            className="mt-2 text-xs text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-60"
          >
            {removeGroup.isPending ? "Deleting…" : `Delete “${editGroup.name}”`}
          </button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function GroupBadges({
  groups,
  loading,
}: {
  groups: SubcategoryDto[] | undefined;
  loading: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {loading ? (
        <Skeleton className="h-5 w-24" />
      ) : (groups ?? []).length === 0 ? (
        <span className="text-sm text-muted-foreground">No grade groups</span>
      ) : (
        (groups ?? []).map((g) => (
          <Badge key={g.id} className="bg-secondary text-secondary-foreground">
            {g.name}
            {g.minGrade != null || g.maxGrade != null
              ? ` (${g.minGrade ?? "?"}–${g.maxGrade ?? "?"})`
              : ""}
          </Badge>
        ))
      )}
    </div>
  );
}
