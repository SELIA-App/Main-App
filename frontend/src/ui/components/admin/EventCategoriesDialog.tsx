import { useCategories } from "@/application/events";
import { useSubcategories } from "@/application/categories";
import type { CategoryDto, EventDto } from "@/core/entities";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Badge } from "../ui/badge";
import { Skeleton } from "../ui/skeleton";

/**
 * Read-only view of the categories + grade groups an event offers. These are
 * derived from the event's type (not assigned per-event), so they're shown for
 * reference; edit them under the type in Catalog.
 */
export function EventCategoriesDialog({
  open,
  onOpenChange,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventDto;
}) {
  const categories = useCategories(event.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Categories · {event.name}</DialogTitle>
          <DialogDescription>
            Derived from the event type. Manage them in Catalog.
          </DialogDescription>
        </DialogHeader>

        {categories.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : (categories.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {event.eventTypeId
              ? "This event's type has no categories yet."
              : "No event type assigned — no categories apply."}
          </p>
        ) : (
          <ul className="divide-y">
            {(categories.data ?? []).map((c) => (
              <CategoryRow key={c.id} category={c} />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CategoryRow({ category }: { category: CategoryDto }) {
  const groups = useSubcategories(category.id);
  return (
    <li className="py-3">
      <div className="font-medium">{category.name}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {groups.isLoading ? (
          <Skeleton className="h-5 w-24" />
        ) : (groups.data ?? []).length === 0 ? (
          <span className="text-xs text-muted-foreground">No grade groups</span>
        ) : (
          (groups.data ?? []).map((g) => (
            <Badge key={g.id} className="bg-secondary text-secondary-foreground">
              {g.name}
            </Badge>
          ))
        )}
      </div>
    </li>
  );
}
