import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateEventCategory,
  useUpdateCategory,
  useUpdateEventCategory,
} from "@/application/categories";
import { useCreateCategory } from "@/application/eventTypes";
import type { CategoryDto, ScoreTemplate } from "@/core/entities";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";

const criterionSchema = z.object({
  label: z.string().min(1, "Required"),
  maxPoints: z.coerce.number().min(0, "≥ 0"),
  computed: z.boolean(),
  minScore: z
    .union([z.coerce.number(), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  slug: z.string().min(1, "Slug is required"),
  criteria: z.array(criterionSchema),
});
type FormValues = z.input<typeof schema>;

function toDefaults(category?: CategoryDto | null): FormValues {
  return {
    name: category?.name ?? "",
    slug: category?.slug ?? "",
    criteria:
      category?.scoreTemplate?.criteria?.map((c) => ({
        label: c.label,
        maxPoints: c.maxPoints,
        computed: c.computed,
        minScore: c.minScore ?? "",
      })) ?? [],
  };
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  typeId,
  eventId,
  category,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Owner of the category: a type (default template) or an event (per-event copy). */
  typeId?: string;
  eventId?: string;
  category?: CategoryDto | null;
}) {
  const isEvent = Boolean(eventId);
  // All hooks are instantiated (hooks can't be conditional); we use the pair
  // matching the owner. The unused mutations are never fired.
  const createType = useCreateCategory(typeId ?? "");
  const updateType = useUpdateCategory(typeId ?? "");
  const createEvent = useCreateEventCategory(eventId ?? "");
  const updateEvent = useUpdateEventCategory(eventId ?? "");
  const create = isEvent ? createEvent : createType;
  const update = isEvent ? updateEvent : updateType;
  const editing = Boolean(category);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(category),
  });
  const criteria = useFieldArray({ control: form.control, name: "criteria" });

  useEffect(() => {
    if (open) form.reset(toDefaults(category));
  }, [open, category, form]);

  function onSubmit(values: FormValues) {
    const parsed = schema.parse(values);
    const scoreTemplate: ScoreTemplate | null =
      parsed.criteria.length > 0 ? { criteria: parsed.criteria } : null;
    const payload = { name: parsed.name, slug: parsed.slug, scoreTemplate };
    const onDone = () => {
      toast.success(editing ? "Category updated" : "Category created");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    if (category) {
      update.mutate({ id: category.id, input: payload }, { onSuccess: onDone, onError });
    } else {
      create.mutate(payload, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit category" : "New category"}</DialogTitle>
          <DialogDescription>
            {isEvent
              ? "This category is specific to this event."
              : "Categories belong to this event type and apply to all its editions."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Programming" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Slug</FormLabel>
                    <FormControl>
                      <Input placeholder="programming" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <FormLabel>Scoring criteria</FormLabel>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    criteria.append({
                      label: "",
                      maxPoints: 0,
                      computed: false,
                      minScore: "",
                    })
                  }
                >
                  <Plus className="h-4 w-4" /> Add criterion
                </Button>
              </div>

              {criteria.fields.length === 0 ? (
                <p className="rounded-md border border-dashed py-4 text-center text-sm text-muted-foreground">
                  No scoring — this category is not judged. Add criteria to score it.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[1fr_5rem_5rem_auto_auto] items-center gap-2 px-1 text-xs font-medium text-muted-foreground">
                    <span>Criterion</span>
                    <span>Max</span>
                    <span>Min</span>
                    <span className="whitespace-nowrap">Auto</span>
                    <span />
                  </div>
                  {criteria.fields.map((f, i) => (
                    <div
                      key={f.id}
                      className="grid grid-cols-[1fr_5rem_5rem_auto_auto] items-center gap-2"
                    >
                      <Input
                        placeholder="Correctness"
                        {...form.register(`criteria.${i}.label`)}
                      />
                      <Input
                        type="number"
                        min={0}
                        {...form.register(`criteria.${i}.maxPoints`)}
                      />
                      <Input
                        type="number"
                        placeholder="—"
                        {...form.register(`criteria.${i}.minScore`)}
                      />
                      <label className="flex justify-center" title="Auto-scored (no jury input)">
                        <Checkbox
                          checked={form.watch(`criteria.${i}.computed`)}
                          onCheckedChange={(c) =>
                            form.setValue(`criteria.${i}.computed`, c === true)
                          }
                        />
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => criteria.remove(i)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground">
                    “Auto” criteria are scored automatically (e.g. correctness); the
                    rest require manual jury input.
                  </p>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : editing ? "Save changes" : "Create category"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
