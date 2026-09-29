import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  useCreateSubcategory,
  useUpdateSubcategory,
} from "@/application/categories";
import type { SubcategoryDto } from "@/core/entities";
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
import { Input } from "../ui/input";

const gradeField = z
  .string()
  .refine((v) => v === "" || !Number.isNaN(Number(v)), {
    message: "Стойността трябва да е число",
  });

const schema = z.object({
  name: z.string().min(1, "Името е задължително"),
  minGrade: gradeField,
  maxGrade: gradeField,
});
type FormValues = z.infer<typeof schema>;

function toDefaults(gg?: SubcategoryDto | null): FormValues {
  return {
    name: gg?.name ?? "",
    minGrade: gg?.minGrade != null ? String(gg.minGrade) : "",
    maxGrade: gg?.maxGrade != null ? String(gg.maxGrade) : "",
  };
}

export function GradeGroupFormDialog({
  open,
  onOpenChange,
  categoryId,
  gradeGroup,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryId: string;
  gradeGroup?: SubcategoryDto | null;
  onDelete?: () => void;
}) {
  const create = useCreateSubcategory(categoryId);
  const update = useUpdateSubcategory(categoryId);
  const editing = Boolean(gradeGroup);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(gradeGroup),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(gradeGroup));
  }, [open, gradeGroup, form]);

  function onSubmit(values: FormValues) {
    const payload = {
      name: values.name,
      minGrade: values.minGrade ? Number(values.minGrade) : null,
      maxGrade: values.maxGrade ? Number(values.maxGrade) : null,
    };
    const onDone = () => {
      toast.success(editing ? "Възрастовата група е обновена" : "Възрастовата група е създадена");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Възникна неочаквана грешка");
    if (gradeGroup) {
      update.mutate({ id: gradeGroup.id, input: payload }, { onSuccess: onDone, onError });
    } else {
      create.mutate(payload, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Редактиране на възрастова група" : "Нова възрастова група"}
          </DialogTitle>
          <DialogDescription>
            Възрастова група в категорията (напр. „8–9 клас“).
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Име</FormLabel>
                  <FormControl>
                    <Input placeholder="8–9 клас" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="minGrade"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Минимален клас</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="8" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="maxGrade"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Максимален клас</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="9" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter className="flex items-center justify-between sm:justify-between">
              {editing && onDelete ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={onDelete}
                >
                  Изтрий
                </Button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                  Отказ
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? "Запазване…" : editing ? "Запази промените" : "Създай"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
