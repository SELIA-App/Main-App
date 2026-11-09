import { useId, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, SlidersHorizontal, X } from "lucide-react";
import type { AdminParticipant } from "./AdminParticipantsView";
import {
  type AdminParticipantFilterKey,
  type AdminParticipantFilters,
} from "@/ui/lib/adminParticipantFiltering";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import { Combobox } from "@/ui/components/ui/combobox";
import { Input } from "@/ui/components/ui/input";

type Option = { value: string; label: string };
type FilterDefinition = {
  key: AdminParticipantFilterKey;
  label: string;
  options: Option[];
};

export function AdminParticipantFilterBar({
  rows,
  filters,
  statusFilterActive,
  onChange,
  onClear,
}: {
  rows: AdminParticipant[];
  filters: AdminParticipantFilters;
  statusFilterActive: boolean;
  onChange: (key: keyof AdminParticipantFilters, value: string) => void;
  onClear: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const advancedId = useId();
  const definitions = useMemo<FilterDefinition[]>(() => {
    const distinct = (items: (Option | null)[]) =>
      [...new Map(items.filter((item): item is Option => item !== null).map((item) => [item.value, item])).values()]
        .sort((a, b) => a.label.localeCompare(b.label, "bg"));
    const categories = distinct(rows.map((r) => r.registration?.categoryId
      ? { value: r.registration.categoryId, label: r.category } : null));
    const subcategories = distinct(rows.map((r) => {
      const id = r.registration?.subcategoryId;
      if (!id || (filters.categoryId && r.registration?.categoryId !== filters.categoryId)) return null;
      return { value: id, label: r.subcategoryName ?? id };
    }));
    const additionalCategories = distinct(rows.flatMap((r) =>
      (r.registration?.additionalCategories ?? []).map((c) => ({ value: c.id, label: c.name }))));
    const buses = distinct(rows.map((r) => r.operational?.bus
      ? { value: r.operational.bus.id, label: r.operational.bus.name } : null));
    const schools = distinct(rows.map((r) => r.registration?.schoolId
      ? { value: r.registration.schoolId, label: r.schoolName ?? r.registration.schoolId } : null));
    const cities = distinct(rows.map((r) => {
      const city = r.operational?.school?.settlement ?? r.registration?.settlement;
      return city ? { value: city, label: city } : null;
    }));
    const roles = distinct(rows.map((r) => r.registration
      ? { value: r.registration.participationRole, label: PARTICIPATION_ROLE_LABELS[r.registration.participationRole] } : null));
    const yesNo = [{ value: "yes", label: "Да" }, { value: "no", label: "Не" }];
    return [
      { key: "categoryId", label: "Категория", options: categories },
      { key: "schoolId", label: "Училище", options: [...schools, { value: "none", label: "Без училище" }] },
      { key: "role", label: "Роля", options: roles },
      { key: "subcategoryId", label: "Възрастова група", options: subcategories },
      { key: "additionalCategoryId", label: "Допълнителна категория", options: additionalCategories },
      { key: "city", label: "Град", options: cities },
      { key: "busId", label: "Автобус", options: [...buses, { value: "none", label: "Без автобус" }] },
      { key: "boarding", label: "Качен в автобуса", options: yesNo },
      { key: "arrival", label: "Дошъл на място", options: yesNo },
      { key: "submitted", label: "Предал работа", options: yesNo },
    ];
  }, [rows, filters.categoryId]);
  const [category, school, ...advanced] = definitions;
  const active = definitions.filter(({ key }) => Boolean(filters[key]));
  const advancedCount = advanced.filter(({ key }) => Boolean(filters[key])).length;

  return (
    <div className="space-y-3 border-b p-4">
      <Input
        type="search"
        aria-label="Търсене на участници"
        placeholder="Търсете по име, код, телефон или училище…"
        value={filters.search}
        onChange={(event) => onChange("search", event.target.value)}
        className="h-11"
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(10rem,1fr)_minmax(12rem,1fr)_auto] lg:items-end">
        <FilterSelect definition={category} value={filters.categoryId} onChange={(value) => onChange("categoryId", value)} />
        <div className="min-w-0 space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Училище</span>
          <Combobox
            value={filters.schoolId}
            onChange={(value) => onChange("schoolId", value)}
            ariaLabel="Училище"
            placeholder="Всички училища"
            searchPlaceholder="Търсене на училище…"
            options={[{ value: "", label: "Всички училища" }, ...school.options]}
            className="h-10"
          />
        </div>
        <Button
          type="button"
          variant="default"
          aria-expanded={expanded}
          aria-controls={advancedId}
          onClick={() => setExpanded((value) => !value)}
          className={`h-10 gap-2 border-primary bg-primary font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 hover:text-primary-foreground focus-visible:text-primary-foreground ${expanded ? "ring-2 ring-primary/25 ring-offset-1" : ""}`}
        >
          <SlidersHorizontal className="size-4" />
          <span>{expanded ? "Скрий филтрите" : "Още филтри"}{advancedCount ? ` (${advancedCount})` : ""}</span>
          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </Button>
      </div>
      <div id={advancedId} className={`${expanded ? "grid" : "hidden"} gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`}>
        {advanced.map((definition) => (
          <FilterSelect
            key={definition.key}
            definition={definition}
            value={filters[definition.key]}
            onChange={(value) => onChange(definition.key, value)}
          />
        ))}
      </div>
      {(active.length > 0 || filters.search || statusFilterActive) && (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {filters.search && (
            <button type="button" className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs hover:bg-accent" onClick={() => onChange("search", "")}>
              <span className="truncate">Търсене: {filters.search}</span> <X className="size-3 shrink-0" />
            </button>
          )}
          {active.map(({ key, label, options }) => (
            <button key={key} type="button" className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs hover:bg-accent" onClick={() => onChange(key, "")}>
              <span className="truncate">{label}: {options.find((option) => option.value === filters[key])?.label ?? filters[key]}</span>
              <X className="size-3 shrink-0" />
            </button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClear}
            className="border-destructive/50 font-semibold text-destructive shadow-sm hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="size-3.5" />
            Изчисти филтрите
          </Button>
        </div>
      )}
    </div>
  );
}

function FilterSelect({ definition, value, onChange }: {
  definition: FilterDefinition;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="min-w-0 text-xs font-medium text-muted-foreground">
      {definition.label}
      <select
        className="mt-1 min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Всички</option>
        {definition.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}
