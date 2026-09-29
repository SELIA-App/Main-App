import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  useCreateEventType,
  useUpdateEventType,
} from "@/application/eventTypes";
import type { EventTypeDto } from "@/core/entities";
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

const schema = z.object({ name: z.string().min(1, "Името е задължително") });
type FormValues = z.infer<typeof schema>;

export function EventTypeFormDialog({
  open,
  onOpenChange,
  eventType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventType?: EventTypeDto | null;
}) {
  const create = useCreateEventType();
  const update = useUpdateEventType();
  const editing = Boolean(eventType);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: eventType?.name ?? "" },
  });

  useEffect(() => {
    if (open) form.reset({ name: eventType?.name ?? "" });
  }, [open, eventType, form]);

  function onSubmit(values: FormValues) {
    const onDone = () => {
      toast.success(editing ? "Типът е преименуван" : "Типът е създаден");
      onOpenChange(false);
    };
    const onError = (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Възникна неочаквана грешка");
    if (eventType) {
      update.mutate({ id: eventType.id, input: values }, { onSuccess: onDone, onError });
    } else {
      create.mutate(values, { onSuccess: onDone, onError });
    }
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Редактиране на тип събитие" : "Нов тип събитие"}</DialogTitle>
          <DialogDescription>
            Категориите и възрастовите групи се дефинират за тип събитие и се
            използват повторно във всички негови издания.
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
                    <Input placeholder="ИТ състезание" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Отказ
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Запазване…" : editing ? "Запази" : "Създай"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
