import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Filter,
  GripVertical,
  ListOrdered,
  Loader2,
  SlidersHorizontal,
  Square,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useCategories } from "@/application/events";
import {
  useEventParticipants,
  useExportParticipants,
  useExportSchema,
} from "@/application/registrations";
import { useSchools } from "@/application/schools";
import { qk } from "@/application/queryKeys";
import { gateways } from "@/services/container";
import { formatDateTime } from "@/lib/datetime";
import type {
  EventParticipant,
  ParticipationRole,
  RegistrationStatus,
  SchoolDto,
} from "@/core/entities";
import {
  ACCOMMODATION_LABELS,
  DIET_LABELS,
  PARTICIPATION_ROLE_LABELS,
  REGISTRATION_STATUS_LABELS,
  TRANSPORTATION_LABELS,
} from "@/core/entities";
import type { ExportColumnDto } from "@/core/ports";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { cn } from "@/lib/utils";

const LOCAL_STORAGE_KEY = "selia_participant_export_columns";

const DEFAULT_COLUMNS: ExportColumnDto[] = [
  { id: "code", label: "Код", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: true },
  { id: "name", label: "Трите имена", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: true },
  { id: "givenName", label: "Собствено име", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: false },
  { id: "middleName", label: "Бащино име", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: false },
  { id: "familyName", label: "Фамилно име", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: false },
  { id: "gender", label: "Пол", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: false },
  { id: "birthdate", label: "Дата на раждане", group: "identity", groupLabel: "Идентичност & Име", defaultSelected: false },
  { id: "email", label: "Имейл", group: "contact", groupLabel: "Контакти", defaultSelected: true },
  { id: "phone", label: "Телефон", group: "contact", groupLabel: "Контакти", defaultSelected: true },
  { id: "githubUsername", label: "GitHub", group: "contact", groupLabel: "Контакти", defaultSelected: false },
  { id: "discordId", label: "Discord", group: "contact", groupLabel: "Контакти", defaultSelected: false },
  { id: "participationRole", label: "Роля", group: "academic", groupLabel: "Училище & Клас", defaultSelected: true },
  { id: "schoolFullName", label: "Училище (пълно име)", group: "academic", groupLabel: "Училище & Клас", defaultSelected: true },
  { id: "schoolShortName", label: "Училище (кратко)", group: "academic", groupLabel: "Училище & Клас", defaultSelected: false },
  { id: "settlement", label: "Населено място", group: "academic", groupLabel: "Училище & Клас", defaultSelected: true },
  { id: "region", label: "Област", group: "academic", groupLabel: "Училище & Клас", defaultSelected: false },
  { id: "grade", label: "Клас", group: "academic", groupLabel: "Училище & Клас", defaultSelected: true },
  { id: "categoryName", label: "Категория", group: "competition", groupLabel: "Състезание", defaultSelected: true },
  { id: "subcategoryName", label: "Възрастова група / Подкатегория", group: "competition", groupLabel: "Състезание", defaultSelected: true },
  { id: "teacherSubject", label: "Учебен предмет", group: "competition", groupLabel: "Състезание", defaultSelected: false },
  { id: "diet", label: "Меню / Хранене", group: "preferences", groupLabel: "Мерки & Меню", defaultSelected: false },
  { id: "tshirtSize", label: "Размер тениска", group: "preferences", groupLabel: "Мерки & Меню", defaultSelected: false },
  { id: "tshirtGender", label: "Кройка тениска", group: "preferences", groupLabel: "Мерки & Меню", defaultSelected: false },
  { id: "accommodationType", label: "Тип настаняване", group: "preferences", groupLabel: "Мерки & Меню", defaultSelected: false },
  { id: "transportationType", label: "Тип транспорт", group: "preferences", groupLabel: "Мерки & Меню", defaultSelected: false },
  { id: "guardianType", label: "Тип настойник", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "parentName", label: "Име на родител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "parentPhone", label: "Телефон на родител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "guardianName", label: "Име на придружител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "guardianPhone", label: "Телефон на придружител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "status", label: "Статус", group: "status", groupLabel: "Статус & Администрация", defaultSelected: true },
  { id: "attended", label: "Присъствие (Check-in)", group: "status", groupLabel: "Статус & Администрация", defaultSelected: true },
  { id: "createdAt", label: "Дата на записване", group: "status", groupLabel: "Статус & Администрация", defaultSelected: false },
];

function getParticipantDisplayName(p: EventParticipant): string {
  const prof = p.participant;
  if (prof?.name && prof.name.trim().length > 0) return prof.name.trim();
  const parts = [prof?.givenName, prof?.middleName, prof?.familyName]
    .filter(Boolean)
    .map((s) => s!.trim());
  if (parts.length > 0) return parts.join(" ");
  return prof?.username || p.registration.logtoSubject;
}

const GUARDIAN_TYPE_LABELS: Record<string, string> = {
  standalone: "Самостоятелно",
  teacher: "Учител",
  parent: "Родител",
  other: "Друг придружител",
};

function formatParticipantExportValue(
  colId: string,
  p: EventParticipant,
  options: {
    catMap: Map<string, string>;
    subcatMap: Map<string, string>;
    schoolMap: Map<string, SchoolDto>;
    fallback?: string;
  },
): string {
  const fallback = options.fallback ?? "—";
  const reg = p.registration;
  const prof = p.participant;
  const school = reg.schoolId ? options.schoolMap.get(reg.schoolId) : undefined;

  switch (colId) {
    case "code":
      return reg.code || fallback;
    case "name":
      return getParticipantDisplayName(p) || fallback;
    case "givenName":
      return prof?.givenName ?? fallback;
    case "middleName":
      return prof?.middleName ?? fallback;
    case "familyName":
      return prof?.familyName ?? fallback;
    case "gender":
      return prof?.gender === "male"
        ? "Мъж"
        : prof?.gender === "female"
          ? "Жена"
          : (prof?.gender ?? fallback);
    case "birthdate":
      return prof?.birthdate ?? fallback;
    case "email":
      return prof?.email ?? fallback;
    case "phone":
      return prof?.phone ?? fallback;
    case "githubUsername":
      return prof?.githubUsername ?? fallback;
    case "discordId":
      return prof?.discordId ?? fallback;
    case "participationRole":
      return (
        PARTICIPATION_ROLE_LABELS[reg.participationRole] ??
        reg.participationRole ??
        fallback
      );
    case "schoolFullName":
      return school?.fullName ?? fallback;
    case "schoolShortName":
      return school?.shortName ?? school?.fullName ?? fallback;
    case "settlement":
      return reg.settlement ?? school?.settlement ?? fallback;
    case "region":
      return reg.region ?? school?.region ?? fallback;
    case "grade":
      return reg.grade != null ? `${reg.grade} клас` : fallback;
    case "categoryName":
      return reg.categoryId ? options.catMap.get(reg.categoryId) ?? fallback : fallback;
    case "subcategoryName":
      return reg.subcategoryId
        ? options.subcatMap.get(reg.subcategoryId) ?? fallback
        : fallback;
    case "teacherSubject":
      return typeof prof?.customData?.teacherSubject === "string"
        ? (prof.customData.teacherSubject as string)
        : fallback;
    case "diet":
      return reg.diet ? DIET_LABELS[reg.diet] ?? reg.diet : fallback;
    case "tshirtSize":
      return reg.tshirtSize ? reg.tshirtSize.toUpperCase() : fallback;
    case "tshirtGender":
      return reg.tshirtGender === "male"
        ? "Мъжка"
        : reg.tshirtGender === "female"
          ? "Женска"
          : fallback;
    case "accommodationType":
      return reg.accommodationType
        ? ACCOMMODATION_LABELS[reg.accommodationType] ?? reg.accommodationType
        : fallback;
    case "transportationType":
      return reg.transportationType
        ? TRANSPORTATION_LABELS[reg.transportationType] ?? reg.transportationType
        : fallback;
    case "guardianType":
      return reg.guardianType
        ? GUARDIAN_TYPE_LABELS[reg.guardianType] ?? reg.guardianType
        : fallback;
    case "parentName":
      return reg.parentName ?? fallback;
    case "parentPhone":
      return reg.parentPhoneNumber ?? fallback;
    case "guardianName":
      return reg.guardianName ?? fallback;
    case "guardianPhone":
      return reg.guardianPhoneNumber ?? fallback;
    case "status":
      return REGISTRATION_STATUS_LABELS[reg.status] ?? reg.status ?? fallback;
    case "attended":
      return reg.attended ? "Да" : "Не";
    case "createdAt":
      return reg.createdAt ? formatDateTime(reg.createdAt) : fallback;
    default:
      return fallback;
  }
}

export function EventExportsPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const categoriesQuery = useCategories(eventId || undefined);
  const participantsQuery = useEventParticipants(eventId || undefined);
  const schemaQuery = useExportSchema(eventId || undefined);
  const exportMutation = useExportParticipants(eventId || "");
  const schoolsQuery = useSchools();

  const categories = categoriesQuery.data ?? [];
  const participants = participantsQuery.data ?? [];

  // Mappings for relation names
  const schoolMap = useMemo(() => {
    return new Map((schoolsQuery.data ?? []).map((s) => [s.id, s]));
  }, [schoolsQuery.data]);

  const subcategoryQueries = useQueries({
    queries: categories.map((cat) => ({
      queryKey: qk.subcategories(cat.id),
      queryFn: () => gateways.categories.listSubcategories(cat.id),
      enabled: Boolean(cat.id),
    })),
  });

  const subcatMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of subcategoryQueries) {
      if (q.data) {
        for (const sc of q.data) {
          map.set(sc.id, sc.name);
        }
      }
    }
    return map;
  }, [subcategoryQueries]);

  const catMap = useMemo(() => {
    return new Map(categories.map((c) => [c.id, c.name]));
  }, [categories]);

  const columns = useMemo(() => {
    return schemaQuery.data?.columns && schemaQuery.data.columns.length > 0
      ? schemaQuery.data.columns
      : DEFAULT_COLUMNS;
  }, [schemaQuery.data?.columns]);

  const columnMap = useMemo(() => {
    return new Map(columns.map((c) => [c.id, c]));
  }, [columns]);

  // Selected Columns state (persisted to localStorage)
  const [selectedColumnIds, setSelectedColumnIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return DEFAULT_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.id);
  });

  // Filter States
  const [selectedRoles, setSelectedRoles] = useState<ParticipationRole[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [onlyAttended, setOnlyAttended] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // Accordion state for column categories
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    identity: true,
    academic: true,
    competition: true,
    contact: true,
    preferences: true,
    guardian: true,
    status: true,
  });

  // Group columns by their group key
  const groupedColumns = useMemo(() => {
    const groups: { key: string; label: string; columns: ExportColumnDto[] }[] = [];
    const groupOrder = [
      "identity",
      "contact",
      "academic",
      "competition",
      "preferences",
      "guardian",
      "status",
    ];

    for (const gKey of groupOrder) {
      const groupCols = columns.filter((c) => c.group === gKey);
      if (groupCols.length > 0) {
        groups.push({
          key: gKey,
          label: groupCols[0].groupLabel,
          columns: groupCols,
        });
      }
    }

    // Capture any columns not in standard groups
    const otherCols = columns.filter((c) => !groupOrder.includes(c.group));
    if (otherCols.length > 0) {
      groups.push({
        key: "other",
        label: "Други",
        columns: otherCols,
      });
    }

    return groups;
  }, [columns]);

  // Toggle single column
  const handleToggleColumn = (id: string) => {
    setSelectedColumnIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((colId) => colId !== id)
        : [...prev, id];
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Reorder column via button
  const handleMoveColumn = (index: number, direction: "up" | "down") => {
    if (direction === "up" && index === 0) return;
    if (direction === "down" && index === selectedColumnIds.length - 1) return;

    setSelectedColumnIds((prev) => {
      const next = [...prev];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Drag-and-drop column reordering state & handlers
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropSlot, setDropSlot] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };

  const handleDragOver = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggedIndex === null) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    const slot = isTopHalf ? index : index + 1;

    // If slot is the dragged item's current position, don't show the line
    if (slot === draggedIndex || slot === draggedIndex + 1) {
      if (dropSlot !== null) setDropSlot(null);
      return;
    }

    if (dropSlot !== slot) {
      setDropSlot(slot);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    e.preventDefault();
    if (draggedIndex === null) {
      setDraggedIndex(null);
      setDropSlot(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    const slot = isTopHalf ? index : index + 1;

    if (slot !== draggedIndex && slot !== draggedIndex + 1) {
      const insertIndex = draggedIndex < slot ? slot - 1 : slot;
      setSelectedColumnIds((prev) => {
        const next = [...prev];
        const [movedItem] = next.splice(draggedIndex, 1);
        next.splice(insertIndex, 0, movedItem);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }

    setDraggedIndex(null);
    setDropSlot(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropSlot(null);
  };

  // Quick group toggles
  const handleToggleAllGroup = (groupCols: ExportColumnDto[], select: boolean) => {
    setSelectedColumnIds((prev) => {
      const groupIds = new Set(groupCols.map((c) => c.id));
      let next: string[];
      if (select) {
        const toAdd = groupCols.map((c) => c.id).filter((id) => !prev.includes(id));
        next = [...prev, ...toAdd];
      } else {
        next = prev.filter((id) => !groupIds.has(id));
      }
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Filter participants in memory for preview and count
  const filteredParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (selectedRoles.length > 0) {
        if (!selectedRoles.includes(p.registration.participationRole)) return false;
      }
      if (selectedStatus !== "all") {
        if (p.registration.status !== selectedStatus) return false;
      }
      if (onlyAttended) {
        if (!p.registration.attended) return false;
      }
      if (selectedCategory !== "all") {
        if (p.registration.categoryId !== selectedCategory) return false;
      }
      return true;
    });
  }, [participants, selectedRoles, selectedStatus, onlyAttended, selectedCategory]);

  // Preview limit state (defaults to 10 rows for optimal performance)
  const [previewLimit, setPreviewLimit] = useState<number>(10);

  // Preview rows formatting (shows top N matches based on previewLimit)
  const previewRows = useMemo(() => {
    return filteredParticipants.slice(0, previewLimit).map((p) => {
      const row: Record<string, string> = {};
      for (const colId of selectedColumnIds) {
        row[colId] = formatParticipantExportValue(colId, p, {
          catMap,
          subcatMap,
          schoolMap,
          fallback: "—",
        });
      }
      return row;
    });
  }, [filteredParticipants, previewLimit, selectedColumnIds, catMap, subcatMap, schoolMap]);

  // Download Handler (.xlsx)
  const handleDownloadExcel = async () => {
    if (selectedColumnIds.length === 0) {
      toast.error("Моля, изберете поне една колона за експорт.");
      return;
    }

    try {
      const blob = await exportMutation.mutateAsync({
        columns: selectedColumnIds,
        filters: {
          roles: selectedRoles.length > 0 ? selectedRoles : undefined,
          status: selectedStatus !== "all" ? [selectedStatus as RegistrationStatus] : undefined,
          attended: onlyAttended ? true : undefined,
          categoryId: selectedCategory !== "all" ? selectedCategory : undefined,
        },
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `participants-${eventSlug}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Excel файлът беше изтеглен успешно!");
    } catch {
      toast.error("Възникна грешка при експортиране на участниците.");
    }
  };

  // Client-side quick CSV download with full UTF-8 BOM
  const handleDownloadCsv = () => {
    if (selectedColumnIds.length === 0) {
      toast.error("Моля, изберете поне една колона за експорт.");
      return;
    }

    const headers = selectedColumnIds.map((id) => columnMap.get(id)?.label ?? id);
    const rows = filteredParticipants.map((p) => {
      return selectedColumnIds.map((colId) => {
        const val = formatParticipantExportValue(colId, p, {
          catMap,
          subcatMap,
          schoolMap,
          fallback: "",
        });
        return `"${val.replace(/"/g, '""')}"`;
      });
    });

    const csvContent =
      "\uFEFF" +
      [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","), ...rows.map((r) => r.join(","))].join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `participants-${eventSlug}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("CSV файлът беше изтеглен успешно!");
  };

  const hasActiveFilters =
    selectedRoles.length > 0 ||
    selectedStatus !== "all" ||
    selectedCategory !== "all" ||
    onlyAttended;

  return (
    <div className="space-y-6">
      {/* Page Header with Action Buttons */}
      <PageHeader
        eyebrow="Event"
        title="Exports"
        description={`Генерирайте и изтеглете структурирани файлове за участници${
          event?.name ? ` в ${event.name}` : ""
        } в Microsoft Excel (.xlsx) и CSV формати.`}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadCsv}
              disabled={exportMutation.isPending || selectedColumnIds.length === 0}
            >
              <Download className="mr-1.5 size-4" />
              Изтегли CSV
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
              onClick={handleDownloadExcel}
              disabled={exportMutation.isPending || selectedColumnIds.length === 0}
            >
              {exportMutation.isPending ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                  Генериране…
                </>
              ) : (
                <>
                  <FileSpreadsheet className="mr-1.5 size-4" />
                  Изтегли Excel (.xlsx)
                </>
              )}
            </Button>
          </div>
        }
      />

      {/* 1. Filters Section */}
      <div className="rounded-xl border bg-card p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Filter className="size-3.5 text-primary" /> 1. Филтриране на участниците
          </Label>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setSelectedRoles([]);
                setSelectedStatus("all");
                setSelectedCategory("all");
                setOnlyAttended(false);
              }}
            >
              Изчисти всички филтри
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Role Filter */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Роля</Label>
            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant={selectedRoles.length === 0 ? "default" : "outline"}
                className="h-8 text-xs px-2.5"
                onClick={() => setSelectedRoles([])}
              >
                Всички
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedRoles.length === 1 && selectedRoles[0] === "student"
                    ? "default"
                    : "outline"
                }
                className="h-8 text-xs px-2.5"
                onClick={() => setSelectedRoles(["student"])}
              >
                Ученици
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedRoles.length === 1 && selectedRoles[0] === "teacher"
                    ? "default"
                    : "outline"
                }
                className="h-8 text-xs px-2.5"
                onClick={() => setSelectedRoles(["teacher"])}
              >
                Учители
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  selectedRoles.length === 1 && selectedRoles[0] === "director"
                    ? "default"
                    : "outline"
                }
                className="h-8 text-xs px-2.5"
                onClick={() => setSelectedRoles(["director"])}
              >
                Ръководители
              </Button>
            </div>
          </div>

          {/* Status Filter */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Статус на регистрацията</Label>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="h-8 text-xs bg-background">
                <SelectValue placeholder="Всички статуси" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички статуси</SelectItem>
                <SelectItem value="confirmed">Потвърдени</SelectItem>
                <SelectItem value="waitlisted">В списък на чакащи</SelectItem>
                <SelectItem value="cancelled">Отказани</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Category Filter */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Състезателна категория</Label>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="h-8 text-xs bg-background">
                <SelectValue placeholder="Всички категории" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички категории</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Check-in Filter */}
          <div className="flex flex-col justify-end space-y-1.5">
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-xs hover:bg-muted/50 transition-colors">
              <Checkbox
                checked={onlyAttended}
                onCheckedChange={(checked) => setOnlyAttended(Boolean(checked))}
              />
              <span className="font-medium text-foreground">Само присъствали (Check-in)</span>
            </label>
          </div>
        </div>
      </div>

      {/* 2. Column Selection & Ordering Panels */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <SlidersHorizontal className="size-3.5 text-primary" /> 2. Избор на данни и подредба на колоните
          </Label>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-primary">
              {selectedColumnIds.length} избрани колони
            </span>
            <span className="text-xs text-muted-foreground">от {columns.length} налични</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Grouped Checklists (7 cols on desktop) */}
          <div className="space-y-3 rounded-xl border bg-card p-4 lg:col-span-7 max-h-[500px] overflow-y-auto shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b">
              <span className="text-xs font-semibold text-muted-foreground uppercase">
                Налични полета по категории
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs text-primary hover:text-primary px-2"
                  onClick={() => {
                    const allIds = columns.map((c) => c.id);
                    setSelectedColumnIds(allIds);
                    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(allIds));
                  }}
                >
                  Избери всички
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs text-destructive hover:text-destructive px-2"
                  onClick={() => {
                    setSelectedColumnIds([]);
                    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
                  }}
                >
                  Изчисти всички
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {groupedColumns.map((group) => {
                const isExpanded = expandedGroups[group.key] ?? true;
                const groupSelectedCount = group.columns.filter((c) =>
                  selectedColumnIds.includes(c.id),
                ).length;
                const isAllSelected = groupSelectedCount === group.columns.length;

                return (
                  <div key={group.key} className="rounded-lg border bg-muted/20 p-2.5 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        className="flex flex-1 items-center gap-2 text-left font-semibold text-xs text-foreground hover:text-primary cursor-pointer"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.key]: !prev[group.key],
                          }))
                        }
                      >
                        {isExpanded ? (
                          <ChevronUp className="size-3.5 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-3.5 text-muted-foreground" />
                        )}
                        <span>{group.label}</span>
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 ml-1">
                          {groupSelectedCount} / {group.columns.length}
                        </Badge>
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                        onClick={() => handleToggleAllGroup(group.columns, !isAllSelected)}
                      >
                        {isAllSelected ? "Изчисти групата" : "Всички от групата"}
                      </Button>
                    </div>

                    {isExpanded && (
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 pl-6 sm:grid-cols-2 pt-1 border-t border-border/40">
                        {group.columns.map((col) => {
                          const isSelected = selectedColumnIds.includes(col.id);
                          return (
                            <label
                              key={col.id}
                              className={cn(
                                "flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs transition-colors",
                                isSelected
                                  ? "bg-primary/10 font-medium text-primary"
                                  : "hover:bg-muted text-muted-foreground",
                              )}
                            >
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => handleToggleColumn(col.id)}
                              />
                              <span className="truncate">{col.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Ordered List with Drag-and-Drop + Controls (5 cols on desktop) */}
          <div className="flex flex-col rounded-xl border bg-card p-4 lg:col-span-5 max-h-[500px] shadow-2xs">
            <div className="mb-2 flex items-center justify-between border-b pb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <ListOrdered className="size-3.5 text-primary" />
                <span>Подредба на колоните</span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                (линията показва точната позиция на поставяне)
              </span>
            </div>

            {selectedColumnIds.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
                <Square className="mb-2 size-6 opacity-30 text-muted-foreground" />
                <p className="font-medium">Няма избрани колони.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Изберете полета от списъка вляво за да ги включите в експорта.
                </p>
              </div>
            ) : (
              <ul
                className="flex-1 space-y-1.5 overflow-y-auto pr-1"
                onDragLeave={(e) => {
                  const relatedTarget = e.relatedTarget as Node | null;
                  if (!e.currentTarget.contains(relatedTarget)) {
                    setDropSlot(null);
                  }
                }}
              >
                {selectedColumnIds.map((id, index) => {
                  const col = columnMap.get(id);
                  if (!col) return null;
                  const isBeingDragged = draggedIndex === index;
                  const showTopLine = dropSlot === index;
                  const showBottomLine =
                    dropSlot === selectedColumnIds.length &&
                    index === selectedColumnIds.length - 1;

                  return (
                    <li
                      key={`${id}-${index}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDrop={(e) => handleDrop(e, index)}
                      onDragEnd={handleDragEnd}
                      className={cn(
                        "group relative flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5 text-xs shadow-2xs hover:bg-muted/50 transition-colors select-none cursor-grab active:cursor-grabbing",
                        isBeingDragged && "opacity-35 border-dashed border-primary/50 bg-primary/5",
                      )}
                    >
                      {/* Single clean blue insertion line */}
                      {showTopLine && (
                        <div className="pointer-events-none absolute -top-[4px] left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500 rounded-full z-20" />
                      )}
                      {showBottomLine && (
                        <div className="pointer-events-none absolute -bottom-[4px] left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500 rounded-full z-20" />
                      )}

                      <div className="flex items-center gap-2 truncate">
                        <GripVertical className="size-3.5 text-muted-foreground/50 group-hover:text-foreground shrink-0 cursor-grab active:cursor-grabbing" />
                        <span className="flex size-4.5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold font-mono text-primary shrink-0">
                          {index + 1}
                        </span>
                        <span className="truncate font-medium">{col.label}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-foreground"
                          disabled={index === 0}
                          onClick={() => handleMoveColumn(index, "up")}
                          title="Премести напред (нагоре)"
                        >
                          <ArrowUp className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-foreground"
                          disabled={index === selectedColumnIds.length - 1}
                          onClick={() => handleMoveColumn(index, "down")}
                          title="Премести назад (надолу)"
                        >
                          <ArrowDown className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 text-destructive/70 hover:text-destructive"
                          onClick={() => handleToggleColumn(id)}
                          title="Премахни колоната"
                        >
                          <X className="size-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* 3. Live Preview Table */}
      <div className="rounded-xl border bg-card p-5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-emerald-600" />
            <span className="font-bold text-foreground">
              3. Преглед на данните за експорт
            </span>
            <Badge variant="secondary" className="text-[11px] font-medium">
              Общо {filteredParticipants.length} участника
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span>Показване в превюто:</span>
            <Select
              value={String(previewLimit)}
              onValueChange={(val) => setPreviewLimit(Number(val))}
            >
              <SelectTrigger className="h-7 w-[95px] text-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5 реда</SelectItem>
                <SelectItem value="10">10 реда</SelectItem>
                <SelectItem value="25">25 реда</SelectItem>
                <SelectItem value="50">50 реда</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-[11px]">
              (всички {filteredParticipants.length} ще се включат в експорта)
            </span>
          </div>
        </div>

        {previewRows.length > 0 && selectedColumnIds.length > 0 ? (
          <div className="overflow-auto rounded-lg border bg-muted/10 max-h-[320px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b bg-muted/95 backdrop-blur-xs font-semibold text-foreground">
                  {selectedColumnIds.map((id) => (
                    <th key={id} className="whitespace-nowrap px-3 py-2 text-[11px] font-bold">
                      {columnMap.get(id)?.label ?? id}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {previewRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-muted/40 transition-colors">
                    {selectedColumnIds.map((id) => (
                      <td key={id} className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground font-mono">
                        {row[id] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground">
            {participantsQuery.isLoading
              ? "Зареждане на участниците…"
              : "Няма записи, отговарящи на избраните филтри, или няма избрани колони."}
          </div>
        )}
      </div>

      {/* 4. Bottom Action Bar */}
      <div className="rounded-xl border bg-muted/20 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          Формати: <strong>Microsoft Excel OpenXML (.xlsx)</strong> и <strong>CSV (UTF-8)</strong>
        </div>

        <div className="flex items-center gap-2.5 justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadCsv}
            disabled={exportMutation.isPending || selectedColumnIds.length === 0}
          >
            <Download className="mr-1.5 size-4" />
            Изтегли CSV
          </Button>

          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 shadow-sm"
            onClick={handleDownloadExcel}
            disabled={exportMutation.isPending || selectedColumnIds.length === 0}
          >
            {exportMutation.isPending ? (
              <>
                <Loader2 className="mr-1.5 size-4 animate-spin" />
                Генериране…
              </>
            ) : (
              <>
                <FileSpreadsheet className="mr-1.5 size-4" />
                Изтегли Excel (.xlsx)
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
