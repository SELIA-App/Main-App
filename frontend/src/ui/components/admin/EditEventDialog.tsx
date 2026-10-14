import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useUpdateEvent } from "@/application/events";
import { EVENT_DATE_HINTS, type EventDto } from "@/core/entities";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/datetime";
import { EVENT_SLUG_EXAMPLE, eventSlugSchema } from "@/lib/slug";
import { EVENT_SHORT_NAME_MAX } from "@/lib/eventShortName";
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

const editEventSchema = z
  .object({
    name: z.string().trim().min(1, "Името е задължително"),
    // Optional here: events created before short names existed have none. Once
    // set it can't be blanked (checked in onSubmit against the saved value).
    shortName: z
      .string()
      .trim()
      .max(
        EVENT_SHORT_NAME_MAX,
        `Краткото име може да е най-много ${EVENT_SHORT_NAME_MAX} символа`,
      ),
    slug: eventSlugSchema,
    status: z.enum(["draft", "open", "closed"]),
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

type EditEventFormValues = z.infer<typeof editEventSchema>;

function toDefaults(event?: EventDto | null): EditEventFormValues {
  return {
    name: event?.name ?? "",
    shortName: event?.shortName ?? "",
    slug: event?.slug ?? "",
    status: event?.status ?? "draft",
    startsAt: toDateTimeLocal(event?.startsAt),
    endsAt: toDateTimeLocal(event?.endsAt),
    registrationOpensAt: toDateTimeLocal(event?.registrationOpensAt),
    registrationClosesAt: toDateTimeLocal(event?.registrationClosesAt),
  };
}

export interface EditEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: EventDto | null;
  /** Called with the saved event — e.g. to follow a changed slug in the URL. */
  onSaved?: (event: EventDto) => void;
}

export function EditEventDialog({
  open,
  onOpenChange,
  event,
  onSaved,
}: EditEventDialogProps) {
  const update = useUpdateEvent();

  // Cache the event reference so when the parent clears `event` upon closing,
  // the Radix UI exit animation completes smoothly without layout shifts or blank titles.
  const eventRef = useRef<EventDto | null>(event);
  if (event) {
    eventRef.current = event;
  }
  const currentEvent = event ?? eventRef.current;

  const form = useForm<EditEventFormValues>({
    resolver: zodResolver(editEventSchema),
    defaultValues: toDefaults(event),
  });

  useEffect(() => {
    if (open && event) {
      form.reset(toDefaults(event));
    }
  }, [open, event, form]);

  function onSubmit(values: EditEventFormValues) {
    if (!currentEvent) return;
    if (!values.shortName && currentEvent.shortName) {
      form.setError("shortName", { message: "Краткото име е задължително" });
      return;
    }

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

    update.mutate(
      {
        id: currentEvent.id,
        input: {
          name: values.name.trim(),
          ...(values.shortName ? { shortName: values.shortName } : {}),
          slug: values.slug,
          status: values.status,
          startsAt,
          endsAt,
          registrationOpensAt,
          registrationClosesAt,
        },
      },
      {
        onSuccess: (saved) => {
          toast.success("Промените са запазени");
          onOpenChange(false);
          onSaved?.(saved);
        },
        onError: (err) => {
          toast.error(
            err instanceof Error
              ? err.message
              : "Възникна грешка при запазване на промените",
          );
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Редактиране на събитие</DialogTitle>
          <DialogDescription>
            Промяна на график и статус за „{currentEvent?.name}“. Типът на
            събитието е фиксиран.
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
                <FormItem className="sm:col-span-2">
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
              name="shortName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Кратко име</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="ПРОЛЕТ 2026"
                      maxLength={EVENT_SHORT_NAME_MAX}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    До {EVENT_SHORT_NAME_MAX} символа. Показва се в горната лента
                    на настаняването.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="slug"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Кратък адрес (URL)</FormLabel>
                  <FormControl>
                    <Input placeholder={EVENT_SLUG_EXAMPLE} {...field} />
                  </FormControl>
                  <FormDescription>
                    Формат година-тип, напр. {EVENT_SLUG_EXAMPLE}. Само малки
                    латински букви, цифри и тирета.
                    {field.value !== currentEvent?.slug ? (
                      <span className="mt-1 block font-medium text-[var(--warning)]">
                        Старите линкове към събитието ще спрат да работят.
                      </span>
                    ) : null}
                  </FormDescription>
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
                onClick={() => onOpenChange(false)}
              >
                Отказ
              </Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? "Запазване…" : "Запази промените"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
