import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useCreateEvent, useUpdateEvent } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { EVENT_DATE_HINTS, type EventDto } from "@/core/entities";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/datetime";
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
  FormDescription,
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

const schema = z
  .object({
    name: z.string().min(1, "Name is required"),
    eventTypeId: z.string(),
    status: z.enum(["draft", "open", "closed"]),
    startsAt: z.string().min(1, "Start is required"),
    endsAt: z.string().min(1, "End is required"),
    registrationOpensAt: z.string(),
    registrationClosesAt: z.string(),
  })
  .refine((v) => !v.endsAt || !v.startsAt || v.endsAt >= v.startsAt, {
    message: "End must be after start",
    path: ["endsAt"],
  });

type FormValues = z.infer<typeof schema>;

function toDefaults(event?: EventDto | null): FormValues {
  return {
    name: event?.name ?? "",
    eventTypeId: event?.eventTypeId ?? "",
    status: event?.status ?? "draft",
    startsAt: toDateTimeLocal(event?.startsAt),
    endsAt: toDateTimeLocal(event?.endsAt),
    registrationOpensAt: toDateTimeLocal(event?.registrationOpensAt),
    registrationClosesAt: toDateTimeLocal(event?.registrationClosesAt),
  };
}

export function EventFormDialog({
  open,
  onOpenChange,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: EventDto | null;
}) {
  const types = useEventTypes();
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const editing = Boolean(event);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(event),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(event));
  }, [open, event, form]);

  function onSubmit(values: FormValues) {
    const startsAt = fromDateTimeLocal(values.startsAt);
    const endsAt = fromDateTimeLocal(values.endsAt);
    if (!startsAt || !endsAt) return;
    const payload = {
      name: values.name,
      eventTypeId: values.eventTypeId || null,
      status: values.status,
      startsAt,
      endsAt,
      registrationOpensAt: fromDateTimeLocal(values.registrationOpensAt) ?? null,
      registrationClosesAt:
        fromDateTimeLocal(values.registrationClosesAt) ?? null,
    };

    const onDone = () => {
      toast.success(editing ? "Event updated" : "Event created");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Something went wrong");

    if (event) {
      update.mutate({ id: event.id, input: payload }, { onSuccess: onDone, onError });
    } else {
      create.mutate(payload, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit event" : "Create event"}</DialogTitle>
          <DialogDescription>
            Start and end are required. The event type determines which
            categories and grade groups apply.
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
                  <FormLabel>Name</FormLabel>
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
                  <FormLabel>Event type</FormLabel>
                  <Select
                    value={field.value || NO_TYPE}
                    onValueChange={(v) =>
                      field.onChange(v === NO_TYPE ? "" : v)
                    }
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value={NO_TYPE}>— No type —</SelectItem>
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
                  <FormLabel>Status</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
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
                  <FormLabel>Starts at</FormLabel>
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
                  <FormLabel>Ends at</FormLabel>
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
                  <FormLabel>Registration opens</FormLabel>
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
                  <FormLabel>Registration closes</FormLabel>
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
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : editing ? "Save changes" : "Create event"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
