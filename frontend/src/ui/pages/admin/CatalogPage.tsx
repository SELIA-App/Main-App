import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { useDeleteCategory, useDeleteSubcategory } from "@/application/categories";
import {
  useDeleteEventType,
  useEventTypes,
  useTypeCategories,
} from "@/application/eventTypes";
import { useSubcategories } from "@/application/categories";
import type { CategoryDto, EventTypeDto, SubcategoryDto } from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { CategoryFormDialog } from "@/ui/components/admin/CategoryFormDialog";
import { EventTypeFormDialog } from "@/ui/components/admin/EventTypeFormDialog";
import { GradeGroupFormDialog } from "@/ui/components/admin/GradeGroupFormDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { DataTable } from "@/ui/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function CatalogPage() {
  const [typeId, setTypeId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Catalog"
        description="Event types own their categories; categories own their grade groups. Registrations pick from these."
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <EventTypesPanel
          selectedId={typeId}
          onSelect={(id) => {
            setTypeId(id);
            setCategoryId(null);
          }}
        />
        <div className="space-y-6 lg:col-span-2">
          {typeId ? (
            <>
              <CategoriesPanel
                typeId={typeId}
                selectedCategoryId={categoryId}
                onSelectCategory={setCategoryId}
              />
              {categoryId ? (
                <GradeGroupsPanel categoryId={categoryId} />
              ) : (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Select a category to manage its grade groups.
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center text-sm text-muted-foreground">
                Select an event type to manage its categories.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// --- Event types (master navigator) ------------------------------------------

function EventTypesPanel({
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
    <Card className="lg:col-span-1">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Event types</CardTitle>
        <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New
        </Button>
      </CardHeader>
      <CardContent className="space-y-1">
        {types.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (types.data ?? []).length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No types yet.</p>
        ) : (
          (types.data ?? []).map((t) => (
            <div
              key={t.id}
              className={cn(
                "flex items-center gap-1 rounded-md",
                selectedId === t.id && "bg-primary/10",
              )}
            >
              <button
                onClick={() => onSelect(t.id)}
                className={cn(
                  "flex-1 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-accent",
                  selectedId === t.id && "text-primary hover:bg-transparent",
                )}
              >
                {t.name}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEdit(t)}>
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setDel(t)}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))
        )}
      </CardContent>

      <EventTypeFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EventTypeFormDialog
        open={edit !== null}
        onOpenChange={(o) => !o && setEdit(null)}
        eventType={edit}
      />
      <ConfirmDialog
        open={del !== null}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Delete “${del?.name}”?`}
        description="Deletes the type and all its categories and grade groups."
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Type deleted");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Delete failed"),
          });
        }}
      />
    </Card>
  );
}

// --- Categories of the selected type -----------------------------------------

function CategoriesPanel({
  typeId,
  selectedCategoryId,
  onSelectCategory,
}: {
  typeId: string;
  selectedCategoryId: string | null;
  onSelectCategory: (id: string) => void;
}) {
  const categories = useTypeCategories(typeId);
  const remove = useDeleteCategory(typeId);
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<CategoryDto | null>(null);
  const [del, setDel] = useState<CategoryDto | null>(null);

  const columns = useMemo<ColumnDef<CategoryDto>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <button
            onClick={() => onSelectCategory(row.original.id)}
            className={cn(
              "font-medium hover:underline",
              selectedCategoryId === row.original.id && "text-primary",
            )}
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: "slug",
        header: "Slug",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.slug}</span>
        ),
      },
      {
        id: "scored",
        header: "Scored",
        cell: ({ row }) =>
          row.original.scoreTemplate ? (
            <Badge className="bg-brand-purple">scored</Badge>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="text-right">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onSelectCategory(row.original.id)}>
                  Grade groups
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEdit(row.original)}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setDel(row.original)}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [onSelectCategory, selectedCategoryId],
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Categories</CardTitle>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New category
        </Button>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={categories.data ?? []}
          loading={categories.isLoading}
          emptyMessage="No categories in this type yet."
          pageSize={5}
        />
      </CardContent>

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
        title={`Delete “${del?.name}”?`}
        description="Deletes the category and its grade groups."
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
    </Card>
  );
}

// --- Grade groups of the selected category -----------------------------------

function GradeGroupsPanel({ categoryId }: { categoryId: string }) {
  const groups = useSubcategories(categoryId);
  const remove = useDeleteSubcategory(categoryId);
  const [createOpen, setCreateOpen] = useState(false);
  const [edit, setEdit] = useState<SubcategoryDto | null>(null);
  const [del, setDel] = useState<SubcategoryDto | null>(null);

  const columns = useMemo<ColumnDef<SubcategoryDto>[]>(
    () => [
      { accessorKey: "name", header: "Name" },
      {
        id: "range",
        header: "Grades",
        cell: ({ row }) => {
          const { minGrade, maxGrade } = row.original;
          if (minGrade == null && maxGrade == null)
            return <span className="text-muted-foreground">—</span>;
          return (
            <span className="text-muted-foreground">
              {minGrade ?? "?"}–{maxGrade ?? "?"}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="text-right">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setEdit(row.original)}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setDel(row.original)}
                >
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Grade groups</CardTitle>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New grade group
        </Button>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          data={groups.data ?? []}
          loading={groups.isLoading}
          emptyMessage="No grade groups in this category yet."
          pageSize={5}
        />
      </CardContent>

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
        title={`Delete “${del?.name}”?`}
        loading={remove.isPending}
        onConfirm={() => {
          if (!del) return;
          remove.mutate(del.id, {
            onSuccess: () => {
              toast.success("Grade group deleted");
              setDel(null);
            },
            onError: (e) =>
              toast.error(e instanceof Error ? e.message : "Delete failed"),
          });
        }}
      />
    </Card>
  );
}
