import { useEffect } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useCreateEvent } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { EVENT_DATE_HINTS } from "@/core/entities";
import { fromDateTimeLocal } from "@/lib/datetime";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

// Radix Select can't use "" as an item value; this sentinel represents "no type".
const NO_TYPE = "__none__";

const createEventSchema = z
  .object({
    name: z.string().trim().min(1, "Името е задължително"),
    eventTypeId: z.string(),
    status: z.enum(["draft", "open", "closed"]).default("draft"),
    startsAt: z.string().min(1, "Началната дата е задължителна"),
    endsAt: z.string().min(1, "Крайната дата е задължителна"),
    registrationOpensAt: z.string(),
    registrationClosesAt: z.string(),
  })
  .refine((v) => !v.endsAt || !v.startsAt || v.endsAt >= v.startsAt, {
    message: "Крайната дата трябва да е след началната",
    path: ["endsAt"],
  })
  .refine(
    (v) =>
      !v.registrationClosesAt ||
      !v.registrationOpensAt ||
      v.registrationClosesAt >= v.registrationOpensAt,
    {
      message: "Крайният срок за регистрация трябва да е след началния",
      path: ["registrationClosesAt"],
    },
  );

type CreateEventFormValues = z.infer<typeof createEventSchema>;

const defaultValues: CreateEventFormValues = {
  name: "",
  eventTypeId: "",
  status: "draft",
  startsAt: "",
  endsAt: "",
  registrationOpensAt: "",
  registrationClosesAt: "",
};

export interface CreateEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateEventDialog({
  open,
  onOpenChange,
}: CreateEventDialogProps) {
  const types = useEventTypes();
  const create = useCreateEvent();

  const form = useForm<CreateEventFormValues>({
    resolver: zodResolver(createEventSchema) as Resolver<CreateEventFormValues>,
    defaultValues,
  });

  useEffect(() => {
    if (!open) {
      form.reset(defaultValues);
    }
  }, [open, form]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      form.reset(defaultValues);
    }
    onOpenChange(nextOpen);
  };

  function onSubmit(values: CreateEventFormValues) {
    let startsAt: string | undefined;
    let endsAt: string | undefined;
    let registrationOpensAt: string | null = null;
    let registrationClosesAt: string | null = null;

    try {
      startsAt = fromDateTimeLocal(values.startsAt);
      endsAt = fromDateTimeLocal(values.endsAt);
      if (values.registrationOpensAt) {
        registrationOpensAt = fromDateTimeLocal(values.registrationOpensAt) ?? null;
      }
      if (values.registrationClosesAt) {
        registrationClosesAt = fromDateTimeLocal(values.registrationClosesAt) ?? null;
      }
    } catch {
      toast.error("Невалиден формат на датата");
      return;
    }

    if (!startsAt || !endsAt) {
      toast.error("Началната и крайната дата са задължителни");
      return;
    }

    create.mutate(
      {
        name: values.name.trim(),
        eventTypeId: values.eventTypeId || null,
        status: values.status,
        startsAt,
        endsAt,
        registrationOpensAt,
        registrationClosesAt,
      },
      {
        onSuccess: () => {
          toast.success("Състезанието е създадено");
          form.reset(defaultValues);
          onOpenChange(false);
        },
        onError: (err) => {
          toast.error(
            err instanceof Error
              ? err.message
              : "Възникна грешка при създаване на състезанието",
          );
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Ново състезание</DialogTitle>
          <DialogDescription>
            Въведете основните параметри. При избор на тип състезание,
            категориите, подкатегориите и конфигурациите за настаняване ще бъдат
            автоматично копирани като шаблон.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Име</FormLabel>
                  <FormControl>
                    <Input placeholder="SELIA IT 2026" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="eventTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Тип състезание</FormLabel>
                  <Select
                    value={field.value || NO_TYPE}
                    onValueChange={(v) =>
                      field.onChange(v === NO_TYPE ? "" : v)
                    }
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="— Без тип —" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NO_TYPE}>— Без тип —</SelectItem>
                      {(types.data ?? []).map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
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
              name="status"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Статус</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="draft">Чернова</SelectItem>
                      <SelectItem value="open">Отворено</SelectItem>
                      <SelectItem value="closed">Затворено</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="startsAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Начало</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormDescription>{EVENT_DATE_HINTS.startsAt}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="endsAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Край</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormDescription>{EVENT_DATE_HINTS.endsAt}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="registrationOpensAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Начало на регистрацията</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormDescription>
                    {EVENT_DATE_HINTS.registrationOpensAt}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="registrationClosesAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Край на регистрацията</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormDescription>
                    {EVENT_DATE_HINTS.registrationClosesAt}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="sm:col-span-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => handleOpenChange(false)}
              >
                Отказ
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Създаване…" : "Създай състезание"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
