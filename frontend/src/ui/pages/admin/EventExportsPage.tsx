import { useState } from "react";
import {
  Award,
  Download,
  FileSpreadsheet,
  Layers,
  Sparkles,
  Tag,
  Users,
  Utensils,
} from "lucide-react";
import { useCategories } from "@/application/events";
import {
  useEventParticipants,
  useExportSchema,
} from "@/application/registrations";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { ExportParticipantsDialog } from "@/ui/components/admin/ExportParticipantsDialog";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

export function EventExportsPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const [dialogOpen, setDialogOpen] = useState(false);
  const categories = useCategories(eventId || undefined);
  const participants = useEventParticipants(eventId || undefined);
  const schema = useExportSchema(eventId || undefined);

  const participantRows = participants.data ?? [];
  const confirmedCount = participantRows.filter(
    (p) => p.registration.status === "confirmed",
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event"
        title="Exports"
        description="Генерирайте и изтеглете структурирани файлове за участници, баджове, грамоти и логистика в Microsoft Excel (.xlsx) и CSV формати."
        actions={
          <Button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
          >
            <FileSpreadsheet className="size-4" />
            Конфигуриране на експорт
          </Button>
        }
      />

      {/* Overview KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Users className="size-3.5 text-primary" /> Налични записи
            </CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight">
              {participants.isLoading ? "…" : `${participantRows.length} участника`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {confirmedCount} потвърдени регистрации, готови за експортиране
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-emerald-600" /> Поддържани формати
            </CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
              Excel & CSV
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Оформени .xlsx таблици със стилове и автофилтри + UTF-8 CSV с BOM
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Layers className="size-3.5 text-indigo-600" /> Налични колони
            </CardDescription>
            <CardTitle className="text-2xl font-bold tracking-tight text-indigo-700 dark:text-indigo-400">
              {schema.data?.columns?.length ?? 26} полета
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Пълна персонализация и Drag-and-Drop подредба на колоните
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Preset Cards */}
      <div>
        <h3 className="text-sm font-semibold tracking-tight text-foreground mb-3">
          Готови шаблони за експорт
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Badges */}
          <Card className="flex flex-col justify-between border-border hover:border-primary/50 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  <Tag className="size-4" />
                </div>
                <Badge variant="outline" className="text-[10px]">7 колони</Badge>
              </div>
              <CardTitle className="text-base font-semibold">Баджове</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Код, трите имена, роля, училище, населено място, състезателна категория и клас.
              </CardDescription>
            </CardHeader>
            <CardFooter className="pt-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 text-xs font-medium"
                onClick={() => setDialogOpen(true)}
              >
                <Download className="size-3.5" />
                Отвори шаблон
              </Button>
            </CardFooter>
          </Card>

          {/* 2. Certificates */}
          <Card className="flex flex-col justify-between border-border hover:border-primary/50 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Award className="size-4" />
                </div>
                <Badge variant="outline" className="text-[10px]">7 колони</Badge>
              </div>
              <CardTitle className="text-base font-semibold">Грамоти</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Трите имена, училище, населено място, категория, подкатегория, клас и роля.
              </CardDescription>
            </CardHeader>
            <CardFooter className="pt-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 text-xs font-medium"
                onClick={() => setDialogOpen(true)}
              >
                <Download className="size-3.5" />
                Отвори шаблон
              </Button>
            </CardFooter>
          </Card>

          {/* 3. Catering & Logistics */}
          <Card className="flex flex-col justify-between border-border hover:border-primary/50 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Utensils className="size-4" />
                </div>
                <Badge variant="outline" className="text-[10px]">8 колони</Badge>
              </div>
              <CardTitle className="text-base font-semibold">Кетъринг & Мерки</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Трите имена, роля, меню, размер и кройка на тениска, тип настаняване и транспорт.
              </CardDescription>
            </CardHeader>
            <CardFooter className="pt-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 text-xs font-medium"
                onClick={() => setDialogOpen(true)}
              >
                <Download className="size-3.5" />
                Отвори шаблон
              </Button>
            </CardFooter>
          </Card>

          {/* 4. Full Export */}
          <Card className="flex flex-col justify-between border-border hover:border-primary/50 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between mb-1">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Layers className="size-4" />
                </div>
                <Badge variant="outline" className="text-[10px]">Всички полета</Badge>
              </div>
              <CardTitle className="text-base font-semibold">Пълен експорт</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Всички налични данни от регистрационната форма и профила на участника.
              </CardDescription>
            </CardHeader>
            <CardFooter className="pt-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 text-xs font-medium"
                onClick={() => setDialogOpen(true)}
              >
                <Download className="size-3.5" />
                Отвори шаблон
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* Dialog */}
      {eventId && (
        <ExportParticipantsDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          eventId={eventId}
          eventSlug={eventSlug}
          eventName={event?.name}
          categories={categories.data ?? []}
          participants={participantRows}
        />
      )}
    </div>
  );
}
