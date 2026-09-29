import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  useCreateTransportOption,
  useUpdateTransportOption,
} from "@/application/transportOptions";
import {
  ORGANIZED_TRANSPORTATION_TYPES,
  TRANSPORT_ROUTE_LABELS,
  type OrganizedTransportationType,
  type TransportOptionGroupDto,
} from "@/core/entities";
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
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Textarea } from "../ui/textarea";
import { parseChoices } from "@/lib/choices";

const schema = z.object({
  transportationType: z.enum(["organized_sofia", "organized_plovdiv"]),
  label: z.string().trim().min(1, "Въведете въпрос").max(200),
  required: z.boolean(),
  sortOrder: z.string().regex(/^-?\d+$/, "Поредността трябва да е цяло число"),
  choices: z
    .string()
    .refine((raw) => parseChoices(raw).length >= 1, "Въведете поне един отговор")
    .refine((raw) => parseChoices(raw).length <= 30, "Може да има най-много 30 отговора"),
});

type FormValues = z.infer<typeof schema>;

function toDefaults(
  group: TransportOptionGroupDto | null | undefined,
  route: OrganizedTransportationType,
  nextSortOrder: number,
): FormValues {
  return {
    transportationType: group?.transportationType ?? route,
    label: group?.label ?? "",
    required: group?.required ?? true,
    sortOrder: String(group?.sortOrder ?? nextSortOrder),
    choices: group?.choices.join("\n") ?? "",
  };
}

/**
 * Create/edit one transport question for an organised route. Choices are typed
 * one per line — the simplest thing that survives a phone keyboard.
 */
export function TransportOptionGroupDialog({
  open,
  onOpenChange,
  eventId,
  group,
  route,
  nextSortOrder = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  /** Editing an existing group; omit to create. */
  group?: TransportOptionGroupDto | null;
  /** Route preselected for a new group. */
  route: OrganizedTransportationType;
  nextSortOrder?: number;
}) {
  const create = useCreateTransportOption(eventId);
  const update = useUpdateTransportOption(eventId);
  const editing = Boolean(group);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(group, route, nextSortOrder),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(group, route, nextSortOrder));
  }, [open, group, route, nextSortOrder, form]);

  function onSubmit(values: FormValues) {
    const payload = {
      transportationType: values.transportationType,
      label: values.label,
      required: values.required,
      sortOrder: Number(values.sortOrder),
      choices: parseChoices(values.choices),
    };
    const onSuccess = () => {
      toast.success(editing ? "Въпросът е обновен" : "Въпросът е добавен");
      onOpenChange(false);
    };
    if (group) {
      update.mutate({ groupId: group.id, input: payload }, { onSuccess });
    } else {
      create.mutate(payload, { onSuccess });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Редактиране на въпрос" : "Добавяне на въпрос"}</DialogTitle>
          <DialogDescription>
            Участниците, избрали този маршрут, отговарят на въпроса при регистрация.
            Вече дадените отговори се запазват, дори ако промените опциите.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
            <FormField
              control={form.control}
              name="transportationType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Маршрут</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ORGANIZED_TRANSPORTATION_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {TRANSPORT_ROUTE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="label"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Въпрос</FormLabel>
                  <FormControl>
                    <Input placeholder="Кога пристигаш в Пловдив?" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="choices"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Възможни отговори</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={5}
                      placeholder={"преди 12:00\nмежду 12:00 и 15:00\nслед 15:00"}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Въвеждайте по един отговор на ред, в реда на показване.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="sortOrder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Поредност</FormLabel>
                    <FormControl>
                      <Input type="number" step={1} {...field} />
                    </FormControl>
                    <FormDescription>Въпросите с по-малък номер се задават първи.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="required"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start gap-3 pt-7">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(v) => field.onChange(v === true)}
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Задължителен</FormLabel>
                      <FormDescription>Трябва да се отговори, за да се завърши регистрацията.</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Отказ
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Запазване…" : editing ? "Запази" : "Добави"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
