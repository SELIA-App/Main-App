import { ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/lib/utils";

export interface CatalogType {
  id: string;
  name: string;
  categoryCount: number;
}
export interface CatalogCategory {
  id: string;
  typeId: string;
  name: string;
  groups: string[];
}

/**
 * Catalog as a 3-column master-detail: event types drive categories drive grade
 * groups. Selecting a column narrows the next — the ownership hierarchy made
 * spatial, instead of stacked cards.
 */
export function AdminCatalogView({
  types,
  categories,
  selectedTypeId,
  selectedCategoryId,
  onSelectType,
  onSelectCategory,
}: {
  types: CatalogType[];
  categories: CatalogCategory[];
  selectedTypeId: string | null;
  selectedCategoryId: string | null;
  onSelectType: (id: string) => void;
  onSelectCategory: (id: string) => void;
}) {
  const typeCategories = categories.filter((c) => c.typeId === selectedTypeId);
  const selectedCategory =
    typeCategories.find((c) => c.id === selectedCategoryId) ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Platform"
        title="Catalog"
        description="Event types own categories; categories own grade groups."
      />

      <div className="grid min-h-[440px] gap-4 lg:grid-cols-3">
        <Column
          title="Event types"
          onAdd={() => {}}
        >
          {types.map((t) => (
            <ColRow
              key={t.id}
              active={t.id === selectedTypeId}
              onClick={() => onSelectType(t.id)}
              title={t.name}
              meta={`${t.categoryCount}`}
              chevron
            />
          ))}
        </Column>

        <Column
          title={`Categories`}
          onAdd={selectedTypeId ? () => {} : undefined}
        >
          {!selectedTypeId ? (
            <Hint>Select an event type</Hint>
          ) : typeCategories.length === 0 ? (
            <Hint>No categories yet</Hint>
          ) : (
            typeCategories.map((c) => (
              <ColRow
                key={c.id}
                active={c.id === selectedCategoryId}
                onClick={() => onSelectCategory(c.id)}
                title={c.name}
                meta={`${c.groups.length}`}
                chevron
              />
            ))
          )}
        </Column>

        <Column
          title="Grade groups"
          onAdd={selectedCategory ? () => {} : undefined}
        >
          {!selectedCategory ? (
            <Hint>Select a category</Hint>
          ) : selectedCategory.groups.length === 0 ? (
            <Hint>No grade groups</Hint>
          ) : (
            <div className="flex flex-wrap gap-2 p-3">
              {selectedCategory.groups.map((g) => (
                <span
                  key={g}
                  className="rounded-lg border bg-muted px-3 py-1.5 text-sm font-semibold text-muted-foreground"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </Column>
      </div>
    </div>
  );
}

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
            <Plus /> New
          </Button>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

function ColRow({
  active,
  onClick,
  title,
  meta,
  chevron,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  meta?: string;
  chevron?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0",
        active ? "bg-accent" : "hover:bg-accent/50",
      )}
    >
      <span className="min-w-0 flex-1 truncate font-bold">{title}</span>
      {meta ? (
        <span className="shrink-0 text-xs font-semibold text-muted-foreground">
          {meta}
        </span>
      ) : null}
      {chevron ? (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      ) : null}
    </button>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <p className="p-4 text-sm text-muted-foreground">{children}</p>
  );
}
