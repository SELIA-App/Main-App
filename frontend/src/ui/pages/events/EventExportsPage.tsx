import { useCallback, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  GripVertical,
  ListOrdered,
  Loader2,
  Search,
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
import { useTransportOptions } from "@/application/transportOptions";
import { qk } from "@/application/queryKeys";
import { gateways } from "@/services/container";
import { formatDateTime } from "@/lib/datetime";
import type {
  CategoryDto,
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
import type { PaymentStatus } from "@/core/entities/accommodation";
import { PAYMENT_STATUS_LABELS } from "@/ui/components/accommodation/labels";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Input } from "@/ui/components/ui/input";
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

const LEGACY_COMPANY_COLUMN_IDS: Record<string, string[]> = {
  companyEik: ["accommodationCompanyEik", "transportCompanyEik"],
  companyName: ["accommodationCompanyName", "transportCompanyName"],
  companyAddress: [
    "accommodationCompanyAddress",
    "transportCompanyAddress",
  ],
  companyVat: ["accommodationCompanyVat", "transportCompanyVat"],
  companyMol: ["accommodationCompanyMol", "transportCompanyMol"],
};

const COMPANY_COLUMN_GROUPS = [
  {
    id: "accommodation-company",
    label: "Данни за фактура за настаняване",
    columnIds: [
      "accommodationCompanyEik",
      "accommodationCompanyName",
      "accommodationCompanyAddress",
      "accommodationCompanyVat",
      "accommodationCompanyMol",
    ],
  },
  {
    id: "transport-company",
    label: "Данни за фактура за транспорт",
    columnIds: [
      "transportCompanyEik",
      "transportCompanyName",
      "transportCompanyAddress",
      "transportCompanyVat",
      "transportCompanyMol",
    ],
  },
] as const;

const COMPANY_GROUP_COLUMN_IDS = new Set<string>(
  COMPANY_COLUMN_GROUPS.flatMap((group) => group.columnIds),
);

type CompanyColumnGroupDefinition = (typeof COMPANY_COLUMN_GROUPS)[number];

type SelectedColumnItem =
  | {
      kind: "column";
      id: string;
      column: ExportColumnDto;
      index: number;
    }
  | {
      kind: "company-group";
      id: string;
      groupId: string;
      label: string;
      columnIds: readonly string[];
      columns: ExportColumnDto[];
      index: number;
    };

function companyGroupForColumnId(
  columnId: string,
): CompanyColumnGroupDefinition | undefined {
  return COMPANY_COLUMN_GROUPS.find((group) =>
    group.columnIds.some((id) => id === columnId),
  );
}

function normalizeSelectedColumnIds(value: readonly string[]): string[] {
  const result: string[] = [];
  const seenColumnIds = new Set<string>();
  const seenGroupIds = new Set<string>();

  for (const columnId of value) {
    const group = companyGroupForColumnId(columnId);
    if (group) {
      if (seenGroupIds.has(group.id)) continue;
      seenGroupIds.add(group.id);
      for (const groupedColumnId of group.columnIds) {
        if (!seenColumnIds.has(groupedColumnId)) {
          seenColumnIds.add(groupedColumnId);
          result.push(groupedColumnId);
        }
      }
      continue;
    }

    if (!seenColumnIds.has(columnId)) {
      seenColumnIds.add(columnId);
      result.push(columnId);
    }
  }

  return result;
}

function companyFieldLabel(label: string): string {
  const separatorIndex = label.lastIndexOf(" — ");
  return separatorIndex >= 0 ? label.slice(separatorIndex + 3) : label;
}

function migrateSelectedColumnIds(value: unknown[]): string[] {
  return normalizeSelectedColumnIds(
    value.flatMap((id) =>
      typeof id === "string" ? (LEGACY_COMPANY_COLUMN_IDS[id] ?? [id]) : [],
    ),
  );
}

const PARTICIPATION_ROLES: ParticipationRole[] = [
  "student",
  "teacher",
  "director",
  "parent",
  "chaperone",
  "driver",
];

const PARTICIPATION_ROLE_FILTER_LABELS: Record<ParticipationRole, string> = {
  student: "Ученици",
  teacher: "Учители",
  director: "Директори",
  parent: "Родители",
  chaperone: "Придружители",
  driver: "Шофьори",
};

const DEFAULT_COLUMNS: ExportColumnDto[] = [
  { id: "code", label: "Код", group: "identity", groupLabel: "Основни данни", defaultSelected: true },
  { id: "name", label: "Трите имена", group: "identity", groupLabel: "Основни данни", defaultSelected: true },
  { id: "nameWithMiddleInitial", label: "Трите имена със съкратено бащино", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "middleInitial", label: "Съкратено бащино име", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "givenName", label: "Собствено име", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "middleName", label: "Бащино име", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "familyName", label: "Фамилно име", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "gender", label: "Пол", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "birthdate", label: "Дата на раждане", group: "identity", groupLabel: "Основни данни", defaultSelected: false },
  { id: "email", label: "Имейл", group: "contact", groupLabel: "Контакти", defaultSelected: true },
  { id: "phone", label: "Телефон", group: "contact", groupLabel: "Контакти", defaultSelected: true },
  { id: "githubUsername", label: "GitHub", group: "contact", groupLabel: "Контакти", defaultSelected: false },
  { id: "discordId", label: "Discord", group: "contact", groupLabel: "Контакти", defaultSelected: false },
  { id: "participationRole", label: "Роля", group: "academic", groupLabel: "Училище и клас", defaultSelected: true },
  { id: "schoolFullName", label: "Училище (пълно име)", group: "academic", groupLabel: "Училище и клас", defaultSelected: true },
  { id: "schoolShortName", label: "Училище (кратко)", group: "academic", groupLabel: "Училище и клас", defaultSelected: false },
  { id: "settlement", label: "Населено място", group: "academic", groupLabel: "Училище и клас", defaultSelected: true },
  { id: "region", label: "Област", group: "academic", groupLabel: "Училище и клас", defaultSelected: false },
  { id: "grade", label: "Клас", group: "academic", groupLabel: "Училище и клас", defaultSelected: true },
  { id: "categoryName", label: "Категория", group: "competition", groupLabel: "Състезание", defaultSelected: true },
  { id: "subcategoryName", label: "Възрастова група / Подкатегория", group: "competition", groupLabel: "Състезание", defaultSelected: true },
  { id: "teacherSubject", label: "Учебен предмет", group: "competition", groupLabel: "Състезание", defaultSelected: false },
  { id: "diet", label: "Меню / Хранене", group: "preferences", groupLabel: "Предпочитания и логистика", defaultSelected: false },
  { id: "tshirtSize", label: "Размер тениска", group: "preferences", groupLabel: "Предпочитания и логистика", defaultSelected: false },
  { id: "tshirtGender", label: "Кройка тениска", group: "preferences", groupLabel: "Предпочитания и логистика", defaultSelected: false },
  { id: "accommodationType", label: "Тип настаняване", group: "preferences", groupLabel: "Предпочитания и логистика", defaultSelected: false },
  { id: "transportationType", label: "Тип транспорт", group: "preferences", groupLabel: "Предпочитания и логистика", defaultSelected: false },
  { id: "guardianType", label: "Тип настойник", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "parentName", label: "Име на родител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "parentPhone", label: "Телефон на родител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "guardianName", label: "Име на придружител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "guardianPhone", label: "Телефон на придружител", group: "guardian", groupLabel: "Настойник / Родител", defaultSelected: false },
  { id: "accommodationCompanyEik", label: "Фактура за настаняване — ЕИК", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "transportCompanyEik", label: "Фактура за транспорт — ЕИК", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "accommodationCompanyName", label: "Фактура за настаняване — име", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "transportCompanyName", label: "Фактура за транспорт — име", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "accommodationCompanyAddress", label: "Фактура за настаняване — адрес", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "transportCompanyAddress", label: "Фактура за транспорт — адрес", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "accommodationCompanyVat", label: "Фактура за настаняване — ДДС номер", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "transportCompanyVat", label: "Фактура за транспорт — ДДС номер", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "accommodationCompanyMol", label: "Фактура за настаняване — МОЛ", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "transportCompanyMol", label: "Фактура за транспорт — МОЛ", group: "billing", groupLabel: "Данни за фактура", defaultSelected: false },
  { id: "status", label: "Статус", group: "status", groupLabel: "Статус и администрация", defaultSelected: true },
  { id: "attended", label: "Присъствие", group: "status", groupLabel: "Статус и администрация", defaultSelected: true },
  { id: "createdAt", label: "Дата на записване", group: "status", groupLabel: "Статус и администрация", defaultSelected: false },
  { id: "hotel", label: "Хотел", group: "accommodation", groupLabel: "Настаняване", defaultSelected: false },
  { id: "room", label: "Стая", group: "accommodation", groupLabel: "Настаняване", defaultSelected: false },
  { id: "travelGroup", label: "Група", group: "accommodation", groupLabel: "Настаняване", defaultSelected: false },
  { id: "accommodationPayment", label: "Плащане — настаняване", group: "accommodation", groupLabel: "Настаняване", defaultSelected: false },
  { id: "bus", label: "Автобус", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
  { id: "transportAnswers", label: "Отговори за транспорта", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
  { id: "transportAdvancePayment", label: "Транспорт — платен предварително", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
  { id: "transportOnBusPayment", label: "Транспорт — платен в автобуса", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
  { id: "boarded", label: "Качил се", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
  { id: "arrived", label: "Пристигнал", group: "logistics", groupLabel: "Логистика", defaultSelected: false },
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

type CompanyInvoiceField = "eik" | "name" | "address" | "vat" | "mol";
type CompanyPaymentKey = "accommodation" | "transport";

function getCompanyInvoiceValue(
  p: EventParticipant,
  paymentKey: CompanyPaymentKey,
  field: CompanyInvoiceField,
  fallback: string,
): string {
  const payment =
    p.registration.payment?.[paymentKey] ?? p.registration.payment?.all;
  const exportsInvoice =
    payment?.payerType === "company" ||
    (payment?.payerType === "school" &&
      p.registration.participationRole === "teacher");
  if (!exportsInvoice) return fallback;

  return payment.invoiceDetails?.[field]?.trim() || fallback;
}

function paymentLabel(
  status: PaymentStatus | null | undefined,
  fallback: string,
): string {
  return status ? PAYMENT_STATUS_LABELS[status] : fallback;
}

function formatParticipantExportValue(
  colId: string,
  p: EventParticipant,
  options: {
    catMap: Map<string, string>;
    subcatMap: Map<string, string>;
    schoolMap: Map<string, SchoolDto>;
    /** The event's transport questions, by id (for the answers column). */
    transportLabels: Map<string, string>;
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
    case "nameWithMiddleInitial":
      return [prof?.givenName, prof?.middleName?.trim() ? `${Array.from(prof.middleName.trim())[0]}.` : "", prof?.familyName].filter(Boolean).join(" ") || getParticipantDisplayName(p) || fallback;
    case "middleInitial":
      return prof?.middleName?.trim() ? `${Array.from(prof.middleName.trim())[0]}.` : fallback;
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
    case "accommodationCompanyEik":
      return getCompanyInvoiceValue(p, "accommodation", "eik", fallback);
    case "transportCompanyEik":
      return getCompanyInvoiceValue(p, "transport", "eik", fallback);
    case "accommodationCompanyName":
      return getCompanyInvoiceValue(p, "accommodation", "name", fallback);
    case "transportCompanyName":
      return getCompanyInvoiceValue(p, "transport", "name", fallback);
    case "accommodationCompanyAddress":
      return getCompanyInvoiceValue(p, "accommodation", "address", fallback);
    case "transportCompanyAddress":
      return getCompanyInvoiceValue(p, "transport", "address", fallback);
    case "accommodationCompanyVat":
      return getCompanyInvoiceValue(p, "accommodation", "vat", fallback);
    case "transportCompanyVat":
      return getCompanyInvoiceValue(p, "transport", "vat", fallback);
    case "accommodationCompanyMol":
      return getCompanyInvoiceValue(p, "accommodation", "mol", fallback);
    case "transportCompanyMol":
      return getCompanyInvoiceValue(p, "transport", "mol", fallback);
    case "status":
      return REGISTRATION_STATUS_LABELS[reg.status] ?? reg.status ?? fallback;
    case "attended":
      return reg.attended ? "Да" : "Не";
    case "createdAt":
      return reg.createdAt ? formatDateTime(reg.createdAt) : fallback;
    case "hotel":
      return p.row?.travel?.hotel?.name ?? fallback;
    case "room":
      return p.row?.accommodation?.room?.label ?? fallback;
    case "travelGroup":
      return p.row?.accommodation?.travelGroup?.name ?? fallback;
    case "accommodationPayment":
      return paymentLabel(p.row?.accommodation?.accommodationStatus, fallback);
    case "bus":
      return p.row?.travel?.bus?.name ?? fallback;
    case "transportAnswers": {
      const answers = Object.entries(reg.transportationOptions ?? {}).map(
        ([groupId, choice]) =>
          `${options.transportLabels.get(groupId) ?? groupId}: ${choice}`,
      );
      return answers.length > 0 ? answers.join("; ") : fallback;
    }
    case "transportAdvancePayment":
      return paymentLabel(p.row?.travel?.transportAdvanceStatus, fallback);
    case "transportOnBusPayment":
      return paymentLabel(p.row?.travel?.transportOnBusStatus, fallback);
    case "boarded":
      return p.row?.travel?.boardedAt ? "Да" : "Не";
    case "arrived":
      return p.row?.accommodation?.arrivedAt ? "Да" : "Не";
    default:
      return fallback;
  }
}

const EMPTY_CATEGORIES: CategoryDto[] = [];
const EMPTY_PARTICIPANTS: EventParticipant[] = [];
const EMPTY_SCHOOLS: SchoolDto[] = [];

export function EventExportsPage() {
  const { eventId, eventSlug, event } = useScopedEvent();
  const categoriesQuery = useCategories(eventId || undefined);
  const participantsQuery = useEventParticipants(eventId || undefined);
  const schemaQuery = useExportSchema(eventId || undefined);
  const exportMutation = useExportParticipants(eventId || "");
  const schoolsQuery = useSchools();

  const categories = categoriesQuery.data ?? EMPTY_CATEGORIES;
  const participants = participantsQuery.data ?? EMPTY_PARTICIPANTS;

  // Mappings for relation names
  const schoolMap = useMemo(() => {
    return new Map((schoolsQuery.data ?? EMPTY_SCHOOLS).map((s) => [s.id, s]));
  }, [schoolsQuery.data]);

  const transportOptionsQuery = useTransportOptions(eventId || undefined);
  const transportLabels = useMemo(
    () => new Map((transportOptionsQuery.data ?? []).map((g) => [g.id, g.label])),
    [transportOptionsQuery.data],
  );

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

  const gradeGroups = useMemo(() => {
    return categories.flatMap((category, index) =>
      (subcategoryQueries[index]?.data ?? []).map((gradeGroup) => ({
        ...gradeGroup,
        categoryName: category.name,
      })),
    );
  }, [categories, subcategoryQueries]);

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
      if (stored !== null) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const migrated = migrateSelectedColumnIds(parsed);
          if (JSON.stringify(migrated) !== JSON.stringify(parsed)) {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(migrated));
          }
          return migrated;
        }
      }
    } catch {
      // Fallback
    }
    return normalizeSelectedColumnIds(
      DEFAULT_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.id),
    );
  });

  // Filter States
  const [selectedRoles, setSelectedRoles] = useState<ParticipationRole[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [onlyAttended, setOnlyAttended] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedGradeGroup, setSelectedGradeGroup] = useState<string>("all");

  const handleToggleRole = (role: ParticipationRole) => {
    const next = selectedRoles.includes(role)
      ? selectedRoles.filter((selectedRole) => selectedRole !== role)
      : [...selectedRoles, role];
    setSelectedRoles(next);
    if (!next.includes("student")) setSelectedGradeGroup("all");
  };

  const availableGradeGroups = useMemo(() => {
    return selectedCategory === "all"
      ? gradeGroups
      : gradeGroups.filter((gradeGroup) => gradeGroup.categoryId === selectedCategory);
  }, [gradeGroups, selectedCategory]);

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
    if (
      selectedGradeGroup !== "all" &&
      categoryId !== "all" &&
      !gradeGroups.some(
        (gradeGroup) =>
          gradeGroup.id === selectedGradeGroup && gradeGroup.categoryId === categoryId,
      )
    ) {
      setSelectedGradeGroup("all");
    }
  };

  // Checklist Search state
  const [columnSearch, setColumnSearch] = useState("");
  const [expandedCompanyGroups, setExpandedCompanyGroups] = useState<Set<string>>(
    () => new Set(),
  );

  const handleToggleCompanyGroup = (groupId: string) => {
    setExpandedCompanyGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  // Selected columns in custom order
  const selectedColumns = useMemo(() => {
    return selectedColumnIds
      .map((id) => columnMap.get(id))
      .filter((col): col is ExportColumnDto => Boolean(col));
  }, [selectedColumnIds, columnMap]);

  // Unselected columns
  const unselectedColumns = useMemo(() => {
    return columns.filter((col) => !selectedColumnIds.includes(col.id));
  }, [columns, selectedColumnIds]);

  const companyColumnGroups = useMemo(() => {
    return COMPANY_COLUMN_GROUPS.map((group) => ({
      ...group,
      columns: group.columnIds
        .map((id) => columnMap.get(id))
        .filter((column): column is ExportColumnDto => Boolean(column)),
    }));
  }, [columnMap]);

  const unselectedStandaloneColumns = useMemo(() => {
    return unselectedColumns.filter(
      (column) => !COMPANY_GROUP_COLUMN_IDS.has(column.id),
    );
  }, [unselectedColumns]);

  const selectedColumnItems = useMemo<SelectedColumnItem[]>(() => {
    const items: SelectedColumnItem[] = [];
    const emittedGroupIds = new Set<string>();

    selectedColumnIds.forEach((id, index) => {
      const groupDefinition = companyGroupForColumnId(id);
      if (groupDefinition) {
        if (emittedGroupIds.has(groupDefinition.id)) return;
        emittedGroupIds.add(groupDefinition.id);

        const group = companyColumnGroups.find(
          (candidate) => candidate.id === groupDefinition.id,
        );
        if (!group || group.columns.length === 0) return;

        items.push({
          kind: "company-group",
          id: groupDefinition.columnIds[0],
          groupId: groupDefinition.id,
          label: groupDefinition.label,
          columnIds: groupDefinition.columnIds,
          columns: group.columns,
          index,
        });
        return;
      }

      const column = columnMap.get(id);
      if (column) {
        items.push({ kind: "column", id, column, index });
      }
    });

    return items;
  }, [columnMap, companyColumnGroups, selectedColumnIds]);

  // Filtered versions based on search
  const filteredSelectedColumnItems = useMemo(() => {
    if (!columnSearch.trim()) return selectedColumnItems;
    const query = columnSearch.toLowerCase().trim();

    return selectedColumnItems.filter((item) => {
      if (item.kind === "column") {
        return (
          item.column.label.toLowerCase().includes(query) ||
          item.id.toLowerCase().includes(query)
        );
      }

      return (
        item.label.toLowerCase().includes(query) ||
        item.columns.some(
          (column) =>
            column.label.toLowerCase().includes(query) ||
            column.id.toLowerCase().includes(query),
        )
      );
    });
  }, [columnSearch, selectedColumnItems]);

  const filteredUnselectedColumns = useMemo(() => {
    if (!columnSearch.trim()) return unselectedStandaloneColumns;
    const query = columnSearch.toLowerCase().trim();
    return unselectedStandaloneColumns.filter((col) =>
      col.label.toLowerCase().includes(query) || col.id.toLowerCase().includes(query),
    );
  }, [unselectedStandaloneColumns, columnSearch]);

  const filteredCompanyColumnGroups = useMemo(() => {
    const query = columnSearch.toLowerCase().trim();

    return companyColumnGroups.flatMap((group) => {
      const isSelected = group.columns.some((column) =>
        selectedColumnIds.includes(column.id),
      );
      if (isSelected) return [];

      const matches =
        !query ||
        group.label.toLowerCase().includes(query) ||
        group.columns.some(
          (column) =>
            column.label.toLowerCase().includes(query) ||
            column.id.toLowerCase().includes(query),
        );

      return matches ? [group] : [];
    });
  }, [columnSearch, companyColumnGroups, selectedColumnIds]);

  const handleToggleColumnGroup = (columnIds: readonly string[]) => {
    setSelectedColumnIds((prev) => {
      const allSelected =
        columnIds.length > 0 && columnIds.every((id) => prev.includes(id));
      const next = allSelected
        ? prev.filter((id) => !columnIds.includes(id))
        : normalizeSelectedColumnIds([...prev, ...columnIds]);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Toggle single column (select moves it to top, deselect removes it)
  const handleToggleColumn = (id: string) => {
    const group = companyGroupForColumnId(id);
    if (group) {
      handleToggleColumnGroup(group.columnIds);
      return;
    }

    setSelectedColumnIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((colId) => colId !== id)
        : [...prev, id];
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleSelectAll = () => {
    const allIds = normalizeSelectedColumnIds(columns.map((c) => c.id));
    setSelectedColumnIds(allIds);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(allIds));
  };

  // A saved preset (e.g. "Транспорт", "Всички данни") replaces the selection.
  const handleApplyPreset = (presetColumns: readonly string[]) => {
    const ids = normalizeSelectedColumnIds(
      presetColumns.filter((id) => columnMap.has(id)),
    );
    setSelectedColumnIds(ids);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(ids));
  };

  const handleClearAll = () => {
    setSelectedColumnIds([]);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([]));
  };

  // Drag-and-drop column reordering state & handlers
  const [draggedColId, setDraggedColId] = useState<string | null>(null);
  const [dropTargetColId, setDropTargetColId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<"before" | "after" | null>(null);

  const handleDragStart = (e: React.DragEvent<HTMLElement>, id: string) => {
    setDraggedColId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!draggedColId || draggedColId === targetId) {
      if (dropTargetColId !== null) {
        setDropTargetColId(null);
        setDropPosition(null);
      }
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const isTopHalf = e.clientY < rect.top + rect.height / 2;
    const position = isTopHalf ? "before" : "after";

    if (dropTargetColId !== targetId || dropPosition !== position) {
      setDropTargetColId(targetId);
      setDropPosition(position);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>, targetId: string) => {
    e.preventDefault();
    if (!draggedColId || draggedColId === targetId) {
      setDraggedColId(null);
      setDropTargetColId(null);
      setDropPosition(null);
      return;
    }

    setSelectedColumnIds((prev) => {
      const draggedGroup = companyGroupForColumnId(draggedColId);
      const draggedIds = draggedGroup
        ? [...draggedGroup.columnIds]
        : [draggedColId];
      const targetGroup = companyGroupForColumnId(targetId);
      const targetIds = targetGroup ? targetGroup.columnIds : [targetId];
      const list = prev.filter((id) => !draggedIds.includes(id));
      const targetIndexes = targetIds
        .map((id) => list.indexOf(id))
        .filter((index) => index >= 0);

      if (targetIndexes.length === 0) {
        list.push(...draggedIds);
      } else {
        const insertIndex =
          dropPosition === "before"
            ? Math.min(...targetIndexes)
            : Math.max(...targetIndexes) + 1;
        list.splice(insertIndex, 0, ...draggedIds);
      }

      const next = normalizeSelectedColumnIds(list);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });

    setDraggedColId(null);
    setDropTargetColId(null);
    setDropPosition(null);
  };

  const handleDragEnd = () => {
    setDraggedColId(null);
    setDropTargetColId(null);
    setDropPosition(null);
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
      if (selectedGradeGroup !== "all") {
        if (p.registration.subcategoryId !== selectedGradeGroup) return false;
      }
      return true;
    });
  }, [
    participants,
    selectedRoles,
    selectedStatus,
    onlyAttended,
    selectedCategory,
    selectedGradeGroup,
  ]);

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
          transportLabels,
          fallback: "—",
        });
      }
      return row;
    });
  }, [filteredParticipants, previewLimit, selectedColumnIds, catMap, subcatMap, schoolMap, transportLabels]);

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
          subcategoryId:
            selectedGradeGroup !== "all" ? selectedGradeGroup : undefined,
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
          transportLabels,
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
    selectedGradeGroup !== "all" ||
    onlyAttended;

  const [previewOverflow, setPreviewOverflow] = useState({
    left: false,
    right: false,
  });

  const previewScrollRef = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;

    const measure = () => {
      const maxScrollLeft = element.scrollWidth - element.clientWidth;
      setPreviewOverflow({
        left: element.scrollLeft > 1,
        right: element.scrollLeft < maxScrollLeft - 1,
      });
    };

    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);

    return () => {
      element.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full">
      {/* Page Header with Action Buttons */}
      <PageHeader
        eyebrow="Събитие"
        title="Експорт"
        description={`Генерирайте и изтеглете структурирани файлове за участници${
          event?.name ? ` в ${event.name}` : ""
        } в Microsoft Excel (.xlsx) и CSV формати.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none justify-center"
              onClick={handleDownloadCsv}
              disabled={exportMutation.isPending || selectedColumnIds.length === 0}
            >
              <Download className="mr-1.5 size-4" />
              Изтегли CSV
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs flex-1 sm:flex-none justify-center"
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
                setSelectedGradeGroup("all");
                setOnlyAttended(false);
              }}
            >
              Изчисти всички филтри
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0 items-end">
          {/* Role Filter */}
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium text-foreground block">Роля</Label>
              {selectedRoles.length > 0 && (
                <span className="text-[11px] text-muted-foreground font-medium">
                  {selectedRoles.length} избрани
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={selectedRoles.length === 0 ? "default" : "outline"}
                className="h-8 text-xs px-2.5"
                onClick={() => {
                  setSelectedRoles([]);
                  setSelectedGradeGroup("all");
                }}
              >
                Всички
              </Button>
              {PARTICIPATION_ROLES.map((role) => (
                <Button
                  key={role}
                  type="button"
                  size="sm"
                  variant={selectedRoles.includes(role) ? "default" : "outline"}
                  className="h-8 text-xs px-2.5"
                  onClick={() => handleToggleRole(role)}
                >
                  {PARTICIPATION_ROLE_FILTER_LABELS[role]}
                </Button>
              ))}
            </div>
          </div>

          {/* Grade-group Filter (only students have grade groups) */}
          {selectedRoles.includes("student") && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground block truncate">
                Възрастова група
              </Label>
              <Select value={selectedGradeGroup} onValueChange={setSelectedGradeGroup}>
                <SelectTrigger className="h-8 text-xs bg-background w-full">
                  <SelectValue placeholder="Всички възрастови групи" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Всички възрастови групи</SelectItem>
                  {availableGradeGroups.map((gradeGroup) => (
                    <SelectItem key={gradeGroup.id} value={gradeGroup.id}>
                      {gradeGroup.name}
                      {selectedCategory === "all" ? ` — ${gradeGroup.categoryName}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Status Filter */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground block truncate">
              Статус
            </Label>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="h-8 text-xs bg-background w-full">
                <SelectValue placeholder="Всички статуси" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички статуси</SelectItem>
                <SelectItem value="confirmed">Потвърдени</SelectItem>
                <SelectItem value="waitlisted">В списък на чакащи</SelectItem>
                <SelectItem value="cancelled_by_participant">Отказани от участника</SelectItem>
                <SelectItem value="cancelled_by_admin">Отказани от администратора</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Category Filter */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground block truncate">
              Състезателна категория
            </Label>
            <Select value={selectedCategory} onValueChange={handleCategoryChange}>
              <SelectTrigger className="h-8 text-xs bg-background w-full">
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
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground block truncate">
              Присъствие
            </Label>
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-xs hover:bg-muted/50 transition-colors w-full">
              <Checkbox
                checked={onlyAttended}
                onCheckedChange={(checked) => setOnlyAttended(Boolean(checked))}
              />
              <span className="font-medium text-foreground truncate">Само присъствали</span>
            </label>
          </div>
        </div>
      </div>

      {/* 2. Unified Column Selection & Ordering Checklist Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <SlidersHorizontal className="size-3.5 text-primary" /> 2. Избор на данни и подредба на колоните
          </Label>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-semibold text-primary">
              {selectedColumnIds.length} избрани колони
            </Badge>
            <span className="text-xs text-muted-foreground">от {columns.length} налични</span>
          </div>
        </div>

        <div className="rounded-xl border bg-card shadow-2xs overflow-hidden">
          {/* Toolbar: Search input & Quick Select All / Clear All */}
          <div className="p-3 sm:px-4 border-b bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Търсене на колона…"
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                className="h-8 pl-8 pr-7 text-xs bg-background w-full"
              />
              {columnSearch && (
                <button
                  type="button"
                  onClick={() => setColumnSearch("")}
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-auto">
              {(schemaQuery.data?.presets ?? []).map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-2"
                  title={preset.description}
                  onClick={() => handleApplyPreset(preset.columns)}
                >
                  {preset.name}
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
                onClick={handleSelectAll}
              >
                Избери всички
              </Button>
              <span className="text-muted-foreground/40 text-xs">•</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
                onClick={handleClearAll}
              >
                Изчисти всички
              </Button>
            </div>
          </div>

          {/* Unified Scrollable Checklist Container */}
          <div
            className="max-h-[520px] overflow-y-auto divide-y divide-border/40"
            onDragLeave={(e) => {
              const relatedTarget = e.relatedTarget as Node | null;
              if (!e.currentTarget.contains(relatedTarget)) {
                setDropTargetColId(null);
                setDropPosition(null);
              }
            }}
          >
            {/* Table Column Header */}
            <div className="sticky top-0 z-20 flex items-center gap-3 bg-muted/95 backdrop-blur-xs px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b shadow-2xs select-none">
              <div className="w-14 shrink-0 text-center">Ред</div>
              <div className="w-8 shrink-0 text-center">Избор</div>
              <div className="flex-1 min-w-0">Колона за експорт</div>
            </div>

            {/* SECTION 1: Selected Columns (Drag & Drop Reordering) */}
            <div className="sticky top-[33px] z-10 flex items-center justify-between gap-2 bg-primary/10 px-3 py-1.5 border-b backdrop-blur-xs select-none">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <ListOrdered className="size-3.5 text-primary shrink-0" />
                <span className="text-xs font-bold text-foreground">
                  Избрани колони ({selectedColumns.length})
                </span>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">
                  — Пренареждане чрез влачене (Drag & Drop)
                </span>
              </div>
            </div>

            {filteredSelectedColumnItems.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-6 text-center text-xs text-muted-foreground bg-background/50"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedColId) {
                    setSelectedColumnIds((prev) => {
                      const draggedGroup = companyGroupForColumnId(draggedColId);
                      const draggedIds = draggedGroup
                        ? [...draggedGroup.columnIds]
                        : [draggedColId];
                      const next = normalizeSelectedColumnIds([
                        ...draggedIds,
                        ...prev.filter((id) => !draggedIds.includes(id)),
                      ]);
                      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
                      return next;
                    });
                    setDraggedColId(null);
                  }
                }}
              >
                <Square className="mb-1.5 size-5 opacity-30 text-muted-foreground" />
                <p className="font-medium">
                  {selectedColumns.length === 0
                    ? "Няма избрани колони за експорт."
                    : "Няма избрани колони, отговарящи на търсенето."}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {selectedColumns.length === 0
                    ? "Кликнете върху чекбоксовете по-долу, за да ги добавите в експорта."
                    : "Изчистете търсенето, за да видите всички избрани колони."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/30">
                {filteredSelectedColumnItems.map((item) => {
                  const isBeingDragged = draggedColId === item.id;
                  const showTopLine =
                    dropTargetColId === item.id && dropPosition === "before";
                  const showBottomLine =
                    dropTargetColId === item.id && dropPosition === "after";

                  if (item.kind === "company-group") {
                    const isExpanded =
                      expandedCompanyGroups.has(item.groupId) ||
                      columnSearch.trim().length > 0;

                    return (
                      <div
                        key={`selected-${item.groupId}`}
                        className={cn(
                          "relative bg-primary/[0.03]",
                          isBeingDragged &&
                            "opacity-35 bg-primary/5 border-dashed border-primary",
                        )}
                      >
                        {showTopLine && (
                          <div className="pointer-events-none absolute -top-[1.5px] left-0 right-0 h-[3px] bg-blue-600 dark:bg-blue-500 rounded-full z-30 shadow-xs" />
                        )}
                        {showBottomLine && (
                          <div className="pointer-events-none absolute -bottom-[1.5px] left-0 right-0 h-[3px] bg-blue-600 dark:bg-blue-500 rounded-full z-30 shadow-xs" />
                        )}

                        <div
                          draggable
                          onDragStart={(e) => handleDragStart(e, item.id)}
                          onDragOver={(e) => handleDragOver(e, item.id)}
                          onDrop={(e) => handleDrop(e, item.id)}
                          onDragEnd={handleDragEnd}
                          className="group flex cursor-grab select-none items-center gap-3 bg-primary/[0.06] px-3 py-2.5 text-xs transition-colors hover:bg-primary/10 active:cursor-grabbing"
                        >
                          <div className="flex w-14 shrink-0 items-center justify-center gap-1.5">
                            <GripVertical className="size-3.5 shrink-0 cursor-grab text-muted-foreground/60 group-hover:text-foreground active:cursor-grabbing" />
                            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-primary">
                              {item.index + 1}–{item.index + item.columns.length}
                            </span>
                          </div>

                          <div className="flex w-8 shrink-0 items-center justify-center">
                            <Checkbox
                              checked={true}
                              onCheckedChange={() =>
                                handleToggleColumnGroup(item.columnIds)
                              }
                              aria-label={`Премахни всички полета от ${item.label}`}
                              title="Премахни цялата група"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleToggleCompanyGroup(item.groupId)
                            }
                            aria-expanded={isExpanded}
                            aria-controls={`selected-company-fields-${item.groupId}`}
                            className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-foreground">
                              <ChevronRight
                                className={cn(
                                  "size-3.5 shrink-0 transition-transform",
                                  isExpanded && "rotate-90",
                                )}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <Badge
                              variant="outline"
                              className="shrink-0 px-1.5 py-0 text-[9px] font-bold uppercase tracking-wide"
                            >
                              {item.columns.length} колони
                            </Badge>
                          </button>
                        </div>

                        {isExpanded && (
                          <div
                            id={`selected-company-fields-${item.groupId}`}
                            className="divide-y divide-border/20 border-t border-border/40"
                          >
                            {item.columns.map((column, childIndex) => (
                              <div
                                key={`selected-${column.id}`}
                                className="flex items-center gap-3 bg-background/60 px-3 py-2 text-xs"
                              >
                                <div className="flex w-14 shrink-0 items-center justify-center gap-1.5 text-muted-foreground/50">
                                  <span>↳</span>
                                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 font-mono text-[9px] font-bold text-primary">
                                    {item.index + childIndex + 1}
                                  </span>
                                </div>
                                <div className="flex w-8 shrink-0 items-center justify-center">
                                  <span className="size-1.5 rounded-full bg-primary/50" />
                                </div>
                                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                                  {companyFieldLabel(column.label)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const col = item.column;

                  return (
                    <div
                      key={`selected-${col.id}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, col.id)}
                      onDragOver={(e) => handleDragOver(e, col.id)}
                      onDrop={(e) => handleDrop(e, col.id)}
                      onDragEnd={handleDragEnd}
                      className={cn(
                        "group relative flex items-center gap-3 px-3 py-2 text-xs transition-colors hover:bg-muted/50 select-none bg-background cursor-grab active:cursor-grabbing",
                        isBeingDragged && "opacity-35 bg-primary/5 border-dashed border-primary",
                      )}
                    >
                      {/* Drop indicator line */}
                      {showTopLine && (
                        <div className="pointer-events-none absolute -top-[1.5px] left-0 right-0 h-[3px] bg-blue-600 dark:bg-blue-500 rounded-full z-30 shadow-xs" />
                      )}
                      {showBottomLine && (
                        <div className="pointer-events-none absolute -bottom-[1.5px] left-0 right-0 h-[3px] bg-blue-600 dark:bg-blue-500 rounded-full z-30 shadow-xs" />
                      )}

                      {/* 1. Drag grip & Order # */}
                      <div className="flex w-14 shrink-0 items-center justify-center gap-1.5">
                        <GripVertical className="size-3.5 text-muted-foreground/60 group-hover:text-foreground shrink-0 cursor-grab active:cursor-grabbing" />
                        <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold font-mono text-primary shrink-0">
                          {item.index + 1}
                        </span>
                      </div>

                      {/* 2. Checkbox */}
                      <div className="flex w-8 shrink-0 items-center justify-center">
                        <Checkbox
                          checked={true}
                          onCheckedChange={() => handleToggleColumn(col.id)}
                          title="Премахни от избраните"
                        />
                      </div>

                      {/* 3. Column Label */}
                      <div className="flex-1 min-w-0">
                        <span className="font-semibold text-foreground truncate block">{col.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* SECTION 2: Available Unselected Columns */}
            <div className="sticky top-[33px] z-10 flex items-center gap-2 bg-muted/70 px-3 py-1.5 border-y backdrop-blur-xs select-none">
              <span className="text-xs font-bold text-foreground">
                Налични полета ({unselectedColumns.length})
              </span>
              <span className="text-[11px] text-muted-foreground hidden sm:inline">
                — Кликнете чекбокса за включване в експорта
              </span>
            </div>

            {filteredUnselectedColumns.length === 0 &&
            filteredCompanyColumnGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center text-xs text-muted-foreground bg-muted/10">
                <p className="font-medium">
                  {unselectedColumns.length === 0
                    ? "Всички налични полета са включени в експорта."
                    : "Няма налични полета, отговарящи на търсенето."}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {unselectedColumns.length === 0
                    ? "Можете да пренаредите колоните по-горе чрез плъзгане с мишката."
                    : "Изчистете търсенето, за да видите всички налични колони."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/30">
                {filteredCompanyColumnGroups.map((group) => {
                  const isExpanded =
                    expandedCompanyGroups.has(group.id) ||
                    columnSearch.trim().length > 0;

                  return (
                    <div key={group.id} className="bg-muted/5">
                      <div className="flex items-center gap-3 bg-muted/35 px-3 py-2.5 text-xs">
                        <div className="flex w-14 shrink-0 items-center justify-center">
                          <Badge
                            variant="outline"
                            className="px-1.5 py-0 text-[9px] font-bold uppercase tracking-wide"
                          >
                            Група
                          </Badge>
                        </div>

                        <div className="flex w-8 shrink-0 items-center justify-center">
                          <Checkbox
                            checked={false}
                            onCheckedChange={() =>
                              handleToggleColumnGroup(group.columnIds)
                            }
                            aria-label={`Добави всички полета от ${group.label}`}
                            title="Добави всички полета от групата"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleCompanyGroup(group.id)}
                          aria-expanded={isExpanded}
                          aria-controls={`company-fields-${group.id}`}
                          className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold text-foreground">
                            <ChevronRight
                              className={cn(
                                "size-3.5 shrink-0 transition-transform",
                                isExpanded && "rotate-90",
                              )}
                            />
                            <span className="truncate">{group.label}</span>
                          </span>
                          <span className="hidden shrink-0 text-[10px] text-muted-foreground sm:inline">
                            {group.columns.length} полета · добавят се заедно
                          </span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div
                          id={`company-fields-${group.id}`}
                          className="divide-y divide-border/20 border-t border-border/40"
                        >
                          {group.columns.map((col) => {
                            return (
                              <div
                                key={`unselected-${col.id}`}
                                className="flex select-none items-center gap-3 bg-background/60 px-3 py-2 text-xs"
                              >
                                <div className="flex w-14 shrink-0 items-center justify-center text-muted-foreground/50">
                                  ↳
                                </div>

                                <div className="flex w-8 shrink-0 items-center justify-center">
                                  <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <span className="block truncate text-muted-foreground">
                                    {companyFieldLabel(col.label)}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredUnselectedColumns.map((col) => {
                  const isBeingDragged = draggedColId === col.id;

                  return (
                    <div
                      key={`unselected-${col.id}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, col.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => handleToggleColumn(col.id)}
                      className={cn(
                        "group flex items-center gap-3 px-3 py-2 text-xs transition-colors hover:bg-muted/40 cursor-pointer select-none bg-muted/5",
                        isBeingDragged && "opacity-35 bg-primary/5",
                      )}
                    >
                      {/* 1. Empty spacer / dash */}
                      <div className="flex w-14 shrink-0 items-center justify-center text-muted-foreground/30">
                        —
                      </div>

                      {/* 2. Checkbox */}
                      <div
                        className="flex w-8 shrink-0 items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={false}
                          onCheckedChange={() => handleToggleColumn(col.id)}
                          title="Добави в експорта"
                        />
                      </div>

                      {/* 3. Column Label */}
                      <div className="flex-1 min-w-0">
                        <span className="text-muted-foreground group-hover:text-foreground transition-colors truncate block">
                          {col.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Live Preview Table */}
      <div className="rounded-xl border bg-card p-5 shadow-2xs space-y-3 w-full min-w-0 max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border-b pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="size-4 text-emerald-600 shrink-0" />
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
          <div className="relative overflow-hidden rounded-lg border bg-muted/10">
            <div
              ref={previewScrollRef}
              tabIndex={0}
              role="region"
              aria-label="Преглед на данните — превъртете хоризонтално за още колони"
              className="w-full min-w-0 max-w-full overflow-auto overscroll-x-contain max-h-[340px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
            >
              <table className="w-max min-w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b bg-muted/95 backdrop-blur-xs font-semibold text-foreground">
                    {selectedColumnIds.map((id) => (
                      <th
                        key={id}
                        className="min-w-32 max-w-56 whitespace-normal break-words px-3 py-2 text-[11px] font-bold"
                      >
                        {columnMap.get(id)?.label ?? id}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {previewRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/40 transition-colors">
                      {selectedColumnIds.map((id) => (
                        <td
                          key={id}
                          className="min-w-32 max-w-56 whitespace-normal break-words px-3 py-2 text-xs text-muted-foreground font-mono"
                        >
                          {row[id] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previewOverflow.left && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-20 w-5 bg-gradient-to-r from-foreground/10 via-foreground/[0.03] via-35% to-transparent"
              />
            )}
            {previewOverflow.right && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-20 w-5 bg-gradient-to-l from-foreground/10 via-foreground/[0.03] via-35% to-transparent"
              />
            )}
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
          Формати: <strong>Excel (.xlsx)</strong> и <strong>CSV (UTF-8)</strong>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none justify-center"
            onClick={handleDownloadCsv}
            disabled={exportMutation.isPending || selectedColumnIds.length === 0}
          >
            <Download className="mr-1.5 size-4" />
            Изтегли CSV
          </Button>

          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 shadow-sm flex-1 sm:flex-none justify-center"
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
