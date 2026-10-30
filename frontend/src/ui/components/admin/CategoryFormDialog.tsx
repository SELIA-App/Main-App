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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";

const criterionSchema = z.object({
  label: z.string().min(1, "Задължително поле"),
  maxPoints: z.coerce.number().min(0, "≥ 0"),
  computed: z.boolean(),
});

const schema = z.object({
  name: z.string().min(1, "Името е задължително"),
  criteria: z.array(criterionSchema),
});
type FormValues = z.input<typeof schema>;

function toDefaults(category?: CategoryDto | null): FormValues {
  return {
    name: category?.name ?? "",
    criteria:
      category?.criteria?.map((c) => ({
        label: c.label,
        maxPoints: c.maxPoints,
        computed: c.computed,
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
    // An event's criteria belong to the scoring setup; only templates carry them
    // here, and a template's criteria have no phase.
    const input = isEvent
      ? { name: parsed.name }
      : {
          ...parsed,
          criteria: parsed.criteria.map((c) => ({ ...c, phaseId: null })),
        };
    const onDone = () => {
      toast.success(editing ? "Категорията е обновена" : "Категорията е създадена");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Възникна неочаквана грешка");
    if (category) {
      update.mutate({ id: category.id, input }, { onSuccess: onDone, onError });
    } else {
      create.mutate(input, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Редактиране на категория" : "Нова категория"}</DialogTitle>
          <DialogDescription>
            {isEvent
              ? "Тази категория е специфична за настоящото събитие. Критериите за оценяване се настройват в Оценяване → Настройка."
              : "Категориите принадлежат към този тип събитие и се прилагат за всички негови издания."}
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
                    <Input placeholder="Програмиране" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {isEvent ? null : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <FormLabel>Критерии за оценяване</FormLabel>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    criteria.append({
                      label: "",
                      maxPoints: 0,
                      computed: false,
                    })
                  }
                >
                  <Plus className="h-4 w-4" /> Добави критерий
                </Button>
              </div>

              {criteria.fields.length === 0 ? (
                <p className="rounded-md border border-dashed py-4 text-center text-sm text-muted-foreground">
                  Оценяването не е настроено за тази категория. Добавете критерии, за да я оценявате.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem_6rem_2rem] items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span>Критерий</span>
                    <span>Макс. точки</span>
                    <span>Автоматично</span>
                    <span />
                  </div>
                  {criteria.fields.map((f, i) => (
                    <div
                      key={f.id}
                      className="grid grid-cols-[minmax(0,1fr)_8rem_6rem_2rem] items-center gap-2"
                    >
                      <Input
                        placeholder="Коректност"
                        {...form.register(`criteria.${i}.label`)}
                      />
                      <Input
                        type="number"
                        min={0}
                        title="Най-високата допустима оценка за този критерий"
                        {...form.register(`criteria.${i}.maxPoints`)}
                      />
                      <label className="flex justify-start" title="Автоматично оценяване (без оценка от журито)">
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
                    „Макс. точки“ е най-високата допустима оценка; оценките са от 0 до
                    тази стойност. Автоматичните критерии се оценяват от системата, а
                    останалите — от журито.
                  </p>
                </div>
              )}
            </div>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Отказ
              </Button>
              <Button
                type="submit"
                disabled={pending || (editing && !form.formState.isDirty)}
              >
                {pending ? "Запазване…" : editing ? "Запази промените" : "Създай категория"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
