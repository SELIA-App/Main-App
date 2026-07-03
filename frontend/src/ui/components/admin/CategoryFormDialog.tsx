import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useUpdateCategory } from "@/application/categories";
import { useCreateCategory } from "@/application/eventTypes";
import type { CategoryDto } from "@/core/entities";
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  slug: z.string().min(1, "Slug is required"),
  scoreTemplate: z
    .string()
    .refine(
      (v) => {
        if (!v.trim()) return true;
        try {
          JSON.parse(v);
          return true;
        } catch {
          return false;
        }
      },
      { message: "Must be valid JSON" },
    ),
});
type FormValues = z.infer<typeof schema>;

function toDefaults(category?: CategoryDto | null): FormValues {
  return {
    name: category?.name ?? "",
    slug: category?.slug ?? "",
    scoreTemplate: category?.scoreTemplate
      ? JSON.stringify(category.scoreTemplate, null, 2)
      : "",
  };
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  typeId,
  category,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typeId: string;
  category?: CategoryDto | null;
}) {
  const create = useCreateCategory(typeId);
  const update = useUpdateCategory(typeId);
  const editing = Boolean(category);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(category),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(category));
  }, [open, category, form]);

  function onSubmit(values: FormValues) {
    const scoreTemplate = values.scoreTemplate.trim()
      ? (JSON.parse(values.scoreTemplate) as Record<string, unknown>)
      : null;
    const payload = { name: values.name, slug: values.slug, scoreTemplate };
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit category" : "New category"}</DialogTitle>
          <DialogDescription>
            Categories belong to this event type and apply to all its editions.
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
            <FormField
              control={form.control}
              name="scoreTemplate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Score template</FormLabel>
                  <FormControl>
                    <Textarea
                      className="font-mono text-xs"
                      placeholder='{"factors": {}}'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Optional JSON consumed by the scoring service.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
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
