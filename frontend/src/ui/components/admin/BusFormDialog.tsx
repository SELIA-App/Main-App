import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useCreateBus, useUpdateBus } from "@/application/accommodation";
import {
  ORGANIZED_TRANSPORTATION_TYPES,
  TRANSPORT_ROUTE_LABELS,
  type OrganizedTransportationType,
} from "@/core/entities";
import type { BusDto } from "@/core/entities/accommodation";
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

const schema = z.object({
  name: z.string().trim().min(1, "Името е задължително"),
  operator: z.string(),
  capacity: z.string().refine((v) => v === "" || /^[1-9]\d*$/.test(v), {
    message: "Капацитетът трябва да е положително цяло число",
  }),
  transportationType: z.enum(["organized_sofia", "organized_plovdiv"]),
  departurePoint: z.string(),
  departsAt: z.string(),
});

type FormValues = z.infer<typeof schema>;

function toDefaults(bus: BusDto | null | undefined, route: OrganizedTransportationType): FormValues {
  const type = bus?.transportationType;
  return {
    name: bus?.name ?? "",
    operator: bus?.operator ?? "",
    capacity: bus?.capacity != null ? String(bus.capacity) : "",
    transportationType: type && type !== "personal" ? type : route,
    departurePoint: bus?.departurePoint ?? "",
    departsAt: toDateTimeLocal(bus?.departsAt),
  };
}

/** Create/edit one coach (vehicle) of the event. */
export function BusFormDialog({
  open,
  onOpenChange,
  eventId,
  bus,
  route,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  bus?: BusDto | null;
  /** Route preselected for a new coach. */
  route: OrganizedTransportationType;
}) {
  const create = useCreateBus(eventId);
  const update = useUpdateBus(eventId);
  const editing = Boolean(bus);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(bus, route),
  });

  useEffect(() => {
    if (open) form.reset(toDefaults(bus, route));
  }, [open, bus, route, form]);

  function onSubmit(values: FormValues) {
    const payload = {
      name: values.name,
      operator: values.operator.trim() || null,
      capacity: values.capacity ? Number(values.capacity) : null,
      transportationType: values.transportationType,
      departurePoint: values.departurePoint.trim() || null,
      departsAt: fromDateTimeLocal(values.departsAt) ?? null,
    };
    const onSuccess = () => {
      toast.success(editing ? "Автобусът е обновен" : "Автобусът е добавен");
      onOpenChange(false);
    };
    if (bus) {
      update.mutate({ busId: bus.id, input: payload }, { onSuccess });
    } else {
      create.mutate(payload, { onSuccess });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Редактиране на автобус" : "Добавяне на автобус"}</DialogTitle>
          <DialogDescription>
            Превозно средство, в което екипът разпределя участниците. Маршрутът
            определя кои участници могат да бъдат настанявани в него.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Име</FormLabel>
                  <FormControl>
                    <Input placeholder="Автобус 1" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
              name="operator"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Превозвач</FormLabel>
                  <FormControl>
                    <Input placeholder="незадължително" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="capacity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Капацитет</FormLabel>
                  <FormControl>
                    <Input type="number" min={1} step={1} placeholder="места" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="departurePoint"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Място на отпътуване</FormLabel>
                  <FormControl>
                    <Input placeholder="незадължително" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="departsAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Час на отпътуване</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="sm:col-span-2">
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
