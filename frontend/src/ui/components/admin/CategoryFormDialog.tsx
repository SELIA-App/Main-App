import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateEventCategory,
  useSetCategoryLabels,
  useUpdateCategory,
  useUpdateEventCategory,
} from "@/application/categories";
import { useCreateCategory, useTypeCategories } from "@/application/eventTypes";
import { useCategories } from "@/application/events";
import {
  labelDraftBody,
  labelDraftChanged,
  labelDraftError,
  moveLabel,
  type LabelDraft,
} from "@/ui/lib/categoryLabels";
import { PARTICIPATION_ROLE_LABELS, type CategoryDto, type ParticipationRole } from "@/core/entities";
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
import { hiddenAfterAdditionalOnly } from "@/ui/lib/mainCategories";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const ROLES = Object.keys(PARTICIPATION_ROLE_LABELS) as [ParticipationRole, ...ParticipationRole[]];
const NO_REQUIREMENT = "__none__";

const criterionSchema = z.object({
  label: z.string().min(1, "Задължително поле"),
  maxPoints: z.coerce.number().min(0, "≥ 0"),
  computed: z.boolean(),
});

const schema = z.object({
  name: z.string().min(1, "Името е задължително"),
  criteria: z.array(criterionSchema),
  additionalOnly: z.boolean(),
  hiddenFromPublic: z.boolean(),
  allowedRoles: z.array(z.enum(ROLES)),
  requiresCategoryId: z.string(),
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
    additionalOnly: category?.additionalOnly ?? false,
    hiddenFromPublic: category?.hiddenFromPublic ?? false,
    allowedRoles: (category?.allowedRoles as ParticipationRole[] | null) ?? [],
    requiresCategoryId: category?.requiresCategoryId ?? "",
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
  const setLabels = useSetCategoryLabels({ typeId, eventId });
  // The labels („Етикети“) are edited as a list apart from the form and saved with it.
  const [labelDraft, setLabelDraft] = useState<LabelDraft[]>([]);
  // Other categories of the same owner, for „Изисква участие в“.
  const eventCategories = useCategories(eventId || undefined);
  const typeCategories = useTypeCategories(typeId ?? "");
  const siblings = ((isEvent ? eventCategories.data : typeCategories.data) ?? []).filter(
    (c) => c.id !== category?.id,
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(category),
  });
  const criteria = useFieldArray({ control: form.control, name: "criteria" });

  useEffect(() => {
    if (open) {
      form.reset(toDefaults(category));
      setLabelDraft(category?.labels?.map((l) => ({ id: l.id, name: l.name })) ?? []);
    }
  }, [open, category, form]);

  const labelsChanged =
    editing && labelDraftChanged(labelDraft, category?.labels ?? []);
  const labelError = editing ? labelDraftError(labelDraft) : null;

  function onSubmit(values: FormValues) {
    const parsed = schema.parse(values);
    // An event's criteria belong to the scoring setup; only templates carry them
    // here, and a template's criteria have no phase.
    // The settings below are saved through the update only; creating takes
    // the name (and a template's criteria).
    const settings = {
      additionalOnly: parsed.additionalOnly,
      hiddenFromPublic: parsed.hiddenFromPublic,
      allowedRoles: parsed.allowedRoles.length ? parsed.allowedRoles : null,
      requiresCategoryId: parsed.requiresCategoryId || null,
    };
    const base = isEvent
      ? { name: parsed.name }
      : {
          name: parsed.name,
          criteria: parsed.criteria.map((c) => ({ ...c, phaseId: null })),
        };
    const input = editing ? { ...base, ...settings } : base;
    const onDone = () => {
      toast.success(editing ? "Категорията е обновена" : "Категорията е създадена");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Възникна неочаквана грешка");
    if (category) {
      if (labelError) {
        toast.error(labelError);
        return;
      }
      // The fields first, then the labels; a refusal of either stays on screen as a toast.
      const saveLabels = () =>
        setLabels.mutate(
          { id: category.id, labels: labelDraftBody(labelDraft) },
          { onSuccess: onDone, onError },
        );
      if (form.formState.isDirty) {
        update.mutate(
          { id: category.id, input },
          { onSuccess: labelsChanged ? saveLabels : onDone, onError },
        );
      } else {
        saveLabels();
      }
    } else {
      create.mutate(input, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending || setLabels.isPending;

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

            {editing ? (
              <div className="space-y-3 rounded-md border p-3">
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={form.watch("additionalOnly")}
                    onCheckedChange={(c) => {
                      form.setValue("additionalOnly", c === true, { shouldDirty: true });
                      // Ticking „Само допълнителна“ also hides it from the public
                      // data by default; the other box can still be changed.
                      form.setValue(
                        "hiddenFromPublic",
                        hiddenAfterAdditionalOnly(c === true, form.getValues("hiddenFromPublic")),
                        { shouldDirty: true },
                      );
                    }}
                  />
                  <span>
                    Само допълнителна
                    <span className="block text-xs text-muted-foreground">
                      Не се предлага при регистрация; участници се добавят от екипа.
                    </span>
                  </span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.watch("hiddenFromPublic")}
                    onCheckedChange={(c) =>
                      form.setValue("hiddenFromPublic", c === true, { shouldDirty: true })
                    }
                  />
                  Скрий от публичните данни
                </label>
                <div className="space-y-1.5">
                  <Label>Кой може да участва</Label>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {ROLES.map((role) => {
                      const label = PARTICIPATION_ROLE_LABELS[role];
                      const selected = form.watch("allowedRoles");
                      return (
                        <label key={role} className="flex items-center gap-1.5 text-sm">
                          <Checkbox
                            checked={selected.includes(role)}
                            onCheckedChange={(c) =>
                              form.setValue(
                                "allowedRoles",
                                c === true
                                  ? [...selected, role]
                                  : selected.filter((r) => r !== role),
                                { shouldDirty: true },
                              )
                            }
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ако не е избрана роля, категорията е отворена за всички.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Изисква участие в</Label>
                  <Select
                    value={form.watch("requiresCategoryId") || NO_REQUIREMENT}
                    onValueChange={(v) =>
                      form.setValue("requiresCategoryId", v === NO_REQUIREMENT ? "" : v, {
                        shouldDirty: true,
                      })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_REQUIREMENT}>— Няма —</SelectItem>
                      {siblings.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}

            {editing ? (
              <div className="space-y-2 rounded-md border p-3">
                <div className="flex items-center justify-between">
                  <Label>Етикети</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setLabelDraft([...labelDraft, { name: "" }])}
                  >
                    <Plus className="h-4 w-4" /> Добави етикет
                  </Button>
                </div>
                {labelDraft.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Няма етикети. Добавете, ако участниците трябва да избират при
                    регистрация, например „Дизайн“ или „Концепция“.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {labelDraft.map((label, index) => (
                      <li
                        key={label.id ?? `new-${index}`}
                        className="flex items-center gap-1"
                      >
                        <Input
                          value={label.name}
                          placeholder="Име на етикета"
                          aria-label={`Етикет ${index + 1}`}
                          onChange={(e) =>
                            setLabelDraft(
                              labelDraft.map((l, i) =>
                                i === index ? { ...l, name: e.target.value } : l,
                              ),
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Премести нагоре"
                          disabled={index === 0}
                          onClick={() => setLabelDraft(moveLabel(labelDraft, index, index - 1))}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label="Премести надолу"
                          disabled={index === labelDraft.length - 1}
                          onClick={() => setLabelDraft(moveLabel(labelDraft, index, index + 1))}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Премахни етикет ${label.name || index + 1}`}
                          onClick={() =>
                            setLabelDraft(labelDraft.filter((_, i) => i !== index))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  Когато категорията има етикети, участникът избира един при
                  регистрация. Етикетът помага на журито да сформира групи и не
                  влияе на класирането. Етикет, избран от участници, не може да
                  бъде премахнат.
                </p>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Отказ
              </Button>
              <Button
                type="submit"
                disabled={pending || (editing && !form.formState.isDirty && !labelsChanged)}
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
