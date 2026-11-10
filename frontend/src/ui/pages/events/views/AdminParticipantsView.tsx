import {
  ArrowRight,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Mail,
  Maximize2,
  Phone,
  Pencil,
  Star,
  UserPlus,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import type {
  CategoryDto,
  ParticipantProfileDto,
  PaymentInfo,
  Principal,
  RegistrationDto,
  RegistrationWithAttendanceDto,
  RegistrationStatus,
  SchoolDto,
  SubcategoryDto,
  TransportOptionGroupDto,
} from "@/core/entities";
import { CategoryWithExtras } from "@/ui/components/accommodation/CategoryWithExtras";
import type { AdminParticipantProfileUpdate, RegistrationUpdate } from "@/core/ports";
import type {
  ArrivalStatus,
  CallStatus,
  OperationalParticipantDto,
  PaymentStatus,
} from "@/core/entities/accommodation";
import {
  ACTIVE_REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LABELS,
  isCancelledRegistrationStatus,
  ACCOMMODATION_LABELS,
  DIET_LABELS,
  GUARDIAN_TYPE_LABELS,
  PARTICIPATION_ROLE_LABELS,
  TRANSPORTATION_LABELS,
  TSHIRT_SIZES,
} from "@/core/entities";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { Textarea } from "@/ui/components/ui/textarea";
import { Checkbox } from "@/ui/components/ui/checkbox";
import { Combobox } from "@/ui/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  ARRIVAL_STATUS_LABELS,
  ACCOMMODATION_KIND_LABELS,
  CALL_STATUS_LABELS,
  GENDER_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYER_LABELS,
  TRANSACTION_LABELS,
  placementLabel,
} from "@/ui/components/accommodation/labels";
import {
  canManageArrivals,
  canManageBoarding,
  canManageRegistrations,
  canWriteAttendanceIntent,
  canWriteCallStatus,
  canWriteLogisticsCallStatus,
  canWritePayment,
  canWriteStaffNote,
} from "@/ui/components/accommodation/scopes";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/ui/components/ui/tooltip";
import { registrationStatusBadgeVariant } from "@/ui/components/registration/statusBadge";
import { cn } from "@/lib/utils";
import { schoolOption } from "@/ui/lib/schoolOption";
import { AdditionalCategories } from "@/ui/components/accommodation/AdditionalCategories";
import { AdminParticipantFilterBar } from "./AdminParticipantFilterBar";
import { filterAdminParticipants, type AdminParticipantFilters } from "@/ui/lib/adminParticipantFiltering";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/ui/components/ui/sheet";

/**
 * Whether the current juror/admin may score this participant:
 *  - "assignable"  → they have a jury assignment covering the category
 *  - "unassigned"  → scorable, but the viewer isn't an assigned juror for it
 *  - "no-category" → nothing to score (registration has no category)
 */
export type ScoreState = "assignable" | "unassigned" | "no-category";

type RosterSort = "code" | "name" | "category" | "school";
const ROSTER_COLUMNS = "grid-cols-[minmax(10rem,1.8fr)_minmax(6rem,0.85fr)_minmax(6.5rem,0.9fr)_minmax(3.5rem,0.4fr)_minmax(8rem,1.15fr)_minmax(6rem,0.85fr)_minmax(6rem,0.85fr)_minmax(6rem,0.85fr)_minmax(4.5rem,0.65fr)_minmax(4.5rem,0.65fr)_minmax(5rem,0.7fr)]";

/** The main category, then any additional ones, as one readable line. */
function categoriesLabel(p: AdminParticipant): string {
  const extras = (p.registration?.additionalCategories ?? []).map((c) => c.name);
  return [p.category, ...extras].join(", ");
}

function gradeLabel(grade: number | null | undefined): string {
  return grade != null ? `${grade} клас` : "—";
}

export interface AdminParticipant {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  subcategoryName: string | null;
  schoolName: string | null;
  /** The school's short name, when it has one; the roster shows it instead of the full name. */
  schoolShortName: string | null;
  role: string;
  teacherSubject: string | null;
  status: RegistrationStatus;
  attended: boolean;
  turnedInAt: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledBySubject: string | null;
  cancellationActorName: string | null;
  scoreState: ScoreState;
  registration?: RegistrationWithAttendanceDto;
  profile?: ParticipantProfileDto | null;
  operational?: OperationalParticipantDto | null;
}

interface ParticipantDetailsProps {
  categories: CategoryDto[];
  subcategories: SubcategoryDto[];
  schools: SchoolDto[];
  transportOptions: TransportOptionGroupDto[];
  principal?: Principal;
  onSaveRegistration: (
    id: string,
    input: RegistrationUpdate,
  ) => Promise<void>;
  onSaveProfile: (id: string, input: AdminParticipantProfileUpdate) => Promise<void>;
  logisticsUpdating: boolean;
  onArrivalChange: (id: string, status: ArrivalStatus) => void;
  onBoardingChange: (id: string, boarded: boolean) => void;
  onAttendanceIntentChange: (id: string, willAttend: boolean) => void;
  onCallStatusChange: (id: string, status: CallStatus) => void;
  onLogisticsCallStatusChange: (id: string, status: CallStatus) => void;
  onPaymentChange: (
    id: string,
    input: {
      accommodationStatus?: PaymentStatus | null;
      transportAdvanceStatus?: PaymentStatus | null;
      transportOnBusStatus?: PaymentStatus | null;
    },
  ) => void;
  onBadgeChange: (id: string, issued: boolean) => void;
  onSaveNote: (id: string, note: string | null) => Promise<void>;
}

/**
 * Full-width participant roster with details and actions in a right-side sheet.
 */
export function AdminParticipantsView({
  participants,
  allParticipants,
  selectedId,
  onSelect,
  filters,
  onFilterChange,
  onClearFilters,
  loading,
  showScore,
  activeStatus,
  filterValue,
  statusCounts,
  onFilterStatus,
  onQuickView,
  filterLabel,
  onClearFilter,
  onStatusChange,
  updating = false,
  onScore,
  onOpenJury,
  onExport,
  onAddParticipant,
  onExpand,
  error,
  participantDetails,
}: {
  participants: AdminParticipant[];
  allParticipants: AdminParticipant[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  filters: AdminParticipantFilters;
  onFilterChange: (key: keyof AdminParticipantFilters, value: string) => void;
  onClearFilters: () => void;
  loading?: boolean;
  showScore?: boolean;
  activeStatus?: RegistrationStatus | null;
  filterValue?: string | null;
  statusCounts?: Record<string, number>;
  onFilterStatus?: (status: RegistrationStatus | "cancelled" | "attended" | null) => void;
  onQuickView?: (view: "notArrived" | "notSubmitted") => void;
  filterLabel?: string;
  onClearFilter?: () => void;
  onStatusChange?: (id: string, status: RegistrationStatus) => void;
  /** Prevents a second registration write for the selected participant. */
  updating?: boolean;
  onScore?: (id: string) => void;
  onOpenJury?: () => void;
  onExport?: () => void;
  /** Opens the desk form that registers a participant on the spot. */
  onAddParticipant?: () => void;
  /** Opens the expanded participant table. */
  onExpand?: () => void;
  error?: string;
  participantDetails?: ParticipantDetailsProps;
}) {
  const selected = participants.find((p) => p.id === selectedId) ?? null;
  const selectedRowRef = useRef<HTMLButtonElement | null>(null);
  const [sortBy, setSortBy] = useState<RosterSort>("code");
  const [sortDescending, setSortDescending] = useState(false);
  const sortedParticipants = useMemo(() => participants.toSorted((a, b) => {
    const value = (participant: AdminParticipant) => {
      switch (sortBy) {
        case "name": return participant.name;
        case "category": return participant.category;
        case "school": return participant.schoolShortName ?? participant.schoolName ?? "";
        default: return participant.code;
      }
    };
    const comparison = value(a).localeCompare(value(b), "bg", { numeric: true });
    return (sortDescending ? -1 : 1) * (comparison || a.code.localeCompare(b.code, "bg", { numeric: true }));
  }), [participants, sortBy, sortDescending]);
  const quickViewRows = useMemo(() => filterAdminParticipants(allParticipants, {
    ...filters,
    arrival: "",
    submitted: "",
  }), [allParticipants, filters]);
  const quickCounts = Object.values(filters).some(Boolean)
    ? {
        all: quickViewRows.length,
        confirmed: quickViewRows.filter((p) => p.status === "confirmed").length,
        waitlisted: quickViewRows.filter((p) => p.status === "waitlisted").length,
        cancelled_by_participant: quickViewRows.filter((p) => p.status === "cancelled_by_participant").length,
        cancelled_by_admin: quickViewRows.filter((p) => p.status === "cancelled_by_admin").length,
      }
    : statusCounts;
  const notArrivedCount = quickViewRows.filter((p) => p.operational && !p.operational.logistics.arrivedAt).length;
  const notSubmittedCount = quickViewRows.filter((p) => p.operational && !p.turnedInAt).length;
  const hasActiveFilters = Object.values(filters).some(Boolean) || Boolean(filterValue);

  return (
    <div>
      <PageHeader
        eyebrow="Събитие"
        title="Участници"
        description="Преглеждайте регистрациите и променяйте статуса, присъствието или оценяването."
        actions={
          <>
            {onAddParticipant ? (
              <Button
                type="button"
                size="sm"
                onClick={onAddParticipant}
                className="gap-1.5 font-medium"
              >
                <UserPlus className="size-4" />
                Добави участник
              </Button>
            ) : null}
            {onExpand ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onExpand}
                className="gap-1.5 font-medium"
              >
                <Maximize2 className="size-4" />
                Разширен изглед
              </Button>
            ) : null}
            {onExport ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onExport}
                className="gap-1.5 font-medium"
              >
                <FileSpreadsheet className="size-4 text-emerald-600" />
                Експорт в Excel
              </Button>
            ) : null}
          </>
        }
      />

      <div>
        {/* Roster */}
        <div className="overflow-hidden rounded-xl border bg-card">
          <AdminParticipantFilterBar rows={allParticipants} filters={filters} statusFilterActive={Boolean(filterValue)} onChange={onFilterChange} onClear={onClearFilters} />
          <div className="space-y-2 border-b px-4 py-3">
            <p className="text-xs font-semibold text-muted-foreground">Бързи изгледи</p>
            <div className="flex flex-wrap gap-2">
              {([
                { value: null, label: "Всички", tone: "blue", showDot: false, count: quickCounts?.all },
                { value: "confirmed", label: "Потвърдени", tone: "green", showDot: true, count: quickCounts?.confirmed },
                { value: "waitlisted", label: "Изчакващи", tone: "amber", showDot: true, count: quickCounts?.waitlisted },
                { value: "cancelled_by_participant", label: REGISTRATION_STATUS_LABELS.cancelled_by_participant, tone: "redOutline", showDot: true, count: quickCounts?.cancelled_by_participant },
                { value: "cancelled_by_admin", label: REGISTRATION_STATUS_LABELS.cancelled_by_admin, tone: "red", showDot: true, count: quickCounts?.cancelled_by_admin },
              ] as const).map((view) => (
                <QuickViewButton
                  key={view.value ?? "all"}
                  label={view.label}
                  tone={view.tone}
                  showDot={view.showDot}
                  count={view.count}
                  selected={(filterValue ?? null) === view.value && !filters.arrival && !filters.submitted}
                  onClick={() => onFilterStatus?.((filterValue ?? null) === view.value ? null : view.value)}
                />
              ))}
              <QuickViewButton label="Не са дошли" tone="orange" count={notArrivedCount} selected={filters.arrival === "no" && !filterValue} onClick={() => onQuickView?.("notArrived")} />
              <QuickViewButton label="Не са предали" tone="violet" count={notSubmittedCount} selected={filters.submitted === "no" && !filterValue} onClick={() => onQuickView?.("notSubmitted")} />
              {filterLabel && (
                <button type="button" onClick={onClearFilter} className="inline-flex items-center gap-1 rounded-full border border-primary px-3 py-1.5 text-xs text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {filterLabel} <X className="size-3" />
                </button>
              )}
              {activeStatus && !["confirmed", "waitlisted"].includes(activeStatus) && (
                <button type="button" onClick={onClearFilter} className="inline-flex items-center gap-1 rounded-full border border-primary px-3 py-1.5 text-xs text-primary">
                  {REGISTRATION_STATUS_LABELS[activeStatus]} <X className="size-3" />
                </button>
              )}
            </div>
          </div>
          {!loading && !error && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 text-sm">
              <p aria-live="polite"><span className="font-semibold">{participants.length}</span> от {allParticipants.length} участници</p>
              <div className="flex items-center gap-2">
                <label htmlFor="participant-sort" className="text-xs text-muted-foreground">Подреди по</label>
                <select id="participant-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as RosterSort)} className="h-9 rounded-md border bg-background px-2 text-sm">
                  <option value="code">Код</option>
                  <option value="name">Име</option>
                  <option value="category">Категория</option>
                  <option value="school">Училище</option>
                </select>
                <Button type="button" variant="outline" size="sm" aria-label={sortDescending ? "Сортирай възходящо" : "Сортирай низходящо"} title={sortDescending ? "Възходящо" : "Низходящо"} onClick={() => setSortDescending((value) => !value)}>
                  {sortDescending ? "↓" : "↑"}
                </Button>
              </div>
            </div>
          )}
          {error ? (
            <p role="alert" className="p-6 text-sm text-destructive">
              {error}
            </p>
          ) : loading ? (
            <p className="p-6 text-sm text-muted-foreground">Зареждане…</p>
          ) : participants.length === 0 ? (
            <div className="space-y-3 p-6 text-sm text-muted-foreground">
              <p>{hasActiveFilters
                ? "Няма намерени участници за избраните филтри."
                : "Все още няма регистрации за това събитие."}</p>
              {hasActiveFilters && (
                <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
                  <X className="size-4" /> Изчисти филтрите
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[78rem]">
              <div className={cn("grid gap-2 border-b bg-muted/40 px-4 py-2 text-xs font-semibold text-muted-foreground", ROSTER_COLUMNS)} aria-hidden="true">
                <span>Участник · статус</span>
                <span>Роля</span>
                <span>Категория</span>
                <span>Клас</span>
                <span>Училище</span>
                <span>Град</span>
                <span>Транспорт</span>
                <span>Настаняване</span>
                <span>Качен в автобуса</span>
                <span>Дошъл на място</span>
                <span>Предал работа</span>
              </div>
              <ul>
              {sortedParticipants.map((p) => {
                const city = p.operational?.school?.settlement ?? p.registration?.settlement;
                const grade = gradeLabel(p.registration?.grade);
                const organized = p.registration?.transportationType === "organized_sofia" || p.registration?.transportationType === "organized_plovdiv";
                const boarding = p.operational && organized ? Boolean(p.operational.logistics.boardedAt) : null;
                const arrival = p.operational ? Boolean(p.operational.logistics.arrivedAt) : null;
                const work = isCancelledRegistrationStatus(p.status) ? null : Boolean(p.turnedInAt);
                const bus = p.operational?.bus?.name ?? (p.operational && organized
                  ? "Не е назначен"
                  : p.registration?.transportationType === "personal" ? "Личен транспорт" : "—");
                // Without the operational row there is no hotel to show, only the kind of stay.
                const accommodationType = p.registration?.accommodationType ?? null;
                const accommodation = p.operational
                  ? placementLabel(accommodationType, p.operational.hotel)
                  : accommodationType ? ACCOMMODATION_KIND_LABELS[accommodationType] : "—";
                const allCategories = categoriesLabel(p);
                return <li key={p.id} className="odd:bg-muted/15">
                  <button
                    type="button"
                    onClick={(event) => {
                      selectedRowRef.current = event.currentTarget;
                      onSelect(p.id);
                    }}
                    aria-label={`Отвори ${p.name}, код ${p.code}, ${REGISTRATION_STATUS_LABELS[p.status]}, роля ${p.role}, категория ${allCategories}, клас ${grade}, училище ${p.schoolName ?? "не е посочено"}, град ${city ?? "не е посочен"}, транспорт ${bus}, настаняване ${accommodation}, качен в автобуса: ${factLabel(boarding)}, дошъл на място: ${factLabel(arrival)}, предал работа: ${factLabel(work)}`}
                    className={cn(
                      "w-full border-b px-4 py-3 text-left transition-colors last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      p.id === selectedId ? "bg-accent" : "hover:bg-accent/50",
                    )}
                  >
                    <div className={cn("grid items-center gap-2", ROSTER_COLUMNS)}>
                      <div className="min-w-0">
                        <span className="block break-words font-semibold leading-snug" data-ph-mask>{p.name}</span>
                        <span className="block font-mono text-xs text-muted-foreground" data-ph-mask>{p.code}</span>
                        <Badge variant={registrationStatusBadgeVariant(p.status)} className="mt-1 text-xs">{REGISTRATION_STATUS_LABELS[p.status]}</Badge>
                      </div>
                      <span className="min-w-0 break-words text-sm leading-snug" title={p.role}>{p.role}</span>
                      <span className="min-w-0 break-words text-sm leading-snug" title={allCategories}>
                        <CategoryWithExtras
                          main={p.category}
                          mainName={p.registration?.categoryId ? p.category : null}
                          additional={p.registration?.additionalCategories}
                          inInteractive
                        />
                      </span>
                      <span className="min-w-0 break-words text-sm leading-snug">{grade}</span>
                      <span className="min-w-0 break-words text-sm leading-snug" title={p.schoolName ?? undefined} data-ph-mask>{p.schoolShortName ?? p.schoolName ?? "—"}</span>
                      <span className="min-w-0 break-words text-sm leading-snug" title={city ?? undefined} data-ph-mask>{city ?? "—"}</span>
                      <span className="break-words text-sm leading-snug" title={bus}>{bus}</span>
                      <span className="break-words text-sm leading-snug" title={accommodation}>{accommodation}</span>
                      <RosterFact value={boarding} />
                      <RosterFact value={arrival} />
                      <RosterFact value={work} />
                    </div>
                  </button>
                </li>;
              })}
              </ul>
              </div>
            </div>
          )}
        </div>

        <ParticipantDetailsSheet
          selected={selected}
          onClose={() => onSelect(null)}
          returnFocusRef={selectedRowRef}
          showScore={showScore}
          onStatusChange={onStatusChange}
          updating={updating}
          onScore={onScore}
          onOpenJury={onOpenJury}
          participantDetails={participantDetails}
        />
      </div>
    </div>
  );
}

export interface ParticipantDetailsActions {
  showScore?: boolean;
  onStatusChange?: (id: string, status: RegistrationStatus) => void;
  /** Prevents a second registration write for the selected participant. */
  updating?: boolean;
  onScore?: (id: string) => void;
  onOpenJury?: () => void;
  participantDetails?: ParticipantDetailsProps;
}

/** The selected participant's details and actions in a right-side sheet. */
export function ParticipantDetailsSheet({
  selected,
  onClose,
  returnFocusRef,
  showScore,
  onStatusChange,
  updating = false,
  onScore,
  onOpenJury,
  participantDetails,
}: ParticipantDetailsActions & {
  selected: AdminParticipant | null;
  onClose: () => void;
  /** Receives focus when the sheet closes, if it is still on the page. */
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  return (
    <Sheet open={selected !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-hidden bg-white p-0 sm:max-w-xl"
        onCloseAutoFocus={(event) => {
          if (returnFocusRef.current?.isConnected) {
            event.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
      >
        <SheetHeader className="shrink-0 border-b bg-white pr-16">
          <SheetTitle>Детайли на участник</SheetTitle>
          <SheetDescription>Преглед и действия за избрания участник</SheetDescription>
        </SheetHeader>
      {selected && (
        <div key={selected.id} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-8 pt-4">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-base font-semibold text-muted-foreground">{selected.code}</p>
                <h3 className="mt-1 text-xl font-extrabold leading-tight" data-ph-mask>{selected.name}</h3>
              </div>
              <Badge variant={registrationStatusBadgeVariant(selected.status)}>
                {REGISTRATION_STATUS_LABELS[selected.status]}
              </Badge>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Mail className="size-4" /> {selected.email || "—"}
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Phone className="size-4" /> {selected.phone || "—"}
            </div>
          </div>

          <dl className="divide-y border-y">
            <Row label="Категория" value={selected.category} />
            {selected.registration?.grade != null && (
              <Row label="Клас" value={gradeLabel(selected.registration.grade)} />
            )}
            <Row label="Участва като" value={selected.role} />
            {selected.teacherSubject !== null && (
              <Row label="Предмет на преподаване" value={selected.teacherSubject} />
            )}
          </dl>

          {selected.registration && (
            <AdditionalCategories
              eventId={selected.registration.eventId}
              registrationId={selected.id}
              current={selected.registration.additionalCategories}
            />
          )}

          {isCancelledRegistrationStatus(selected.status) && (
            <DetailSection
              title="Подробности за отказа"
              defaultOpen
              className={cn(
                "space-y-2 rounded-lg border p-4",
                selected.status === "cancelled_by_participant"
                  ? "border-dashed border-destructive/40 bg-destructive/5"
                  : "border-destructive/30 bg-destructive/10",
              )}
            >
              <dl className="space-y-2 text-sm">
                <Row
                  label="Отказана от"
                  value={selected.status === "cancelled_by_participant" ? "Участник" : "Администратор"}
                />
                {selected.cancelledAt && (
                  <Row label="Дата" value={new Date(selected.cancelledAt).toLocaleString()} />
                )}
                {selected.cancellationReason && (
                  <Row label="Причина" value={selected.cancellationReason} />
                )}
                {selected.status === "cancelled_by_admin" && (
                  <Row label="Администратор" value={selected.cancellationActorName ?? "Администратор"} />
                )}
              </dl>
            </DetailSection>
          )}

          {!isCancelledRegistrationStatus(selected.status) && (
            <DetailSection title="Действия" defaultOpen>
              <div className="flex flex-wrap items-center gap-2">
                <ScoringAction selected={selected} showScore={showScore} onScore={onScore} onOpenJury={onOpenJury} />
              </div>
              <p className="text-xs font-medium text-muted-foreground">Статус на регистрацията</p>
              <div className="flex flex-wrap gap-2">
                {ACTIVE_REGISTRATION_STATUSES.map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant="outline"
                    className={cn(
                      "h-9 border-border bg-background font-semibold shadow-sm hover:bg-accent",
                      selected.status === s && s === "confirmed" &&
                        "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white",
                      selected.status === s && s === "waitlisted" &&
                        "border-amber-500 bg-amber-500 text-amber-950 hover:bg-amber-600 hover:text-amber-950",
                    )}
                    disabled={updating || !canManageRegistrations(participantDetails?.principal)}
                    onClick={() => onStatusChange?.(selected.id, s)}
                  >
                    {REGISTRATION_STATUS_LABELS[s]}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 border-border bg-background font-semibold shadow-sm hover:bg-accent"
                  disabled={updating || !canManageRegistrations(participantDetails?.principal)}
                  onClick={() => onStatusChange?.(selected.id, "cancelled_by_admin")}
                >
                  {REGISTRATION_STATUS_LABELS.cancelled_by_admin}
                </Button>
              </div>
            </DetailSection>
          )}
          {selected.registration && participantDetails && (
            <ParticipantDetails
              key={selected.id}
              selected={{
                ...selected,
                registration: selected.registration,
              }}
              updating={updating}
              {...participantDetails}
            />
          )}
        </div>
      )}
      </SheetContent>
    </Sheet>
  );
}

function ScoringAction({ selected, showScore, onScore, onOpenJury }: {
  selected: AdminParticipant;
  showScore?: boolean;
  onScore?: (id: string) => void;
  onOpenJury?: () => void;
}) {
  if (!showScore) return null;
  if (!selected.turnedInAt) {
    return <p className="text-xs text-muted-foreground">Оценяването е достъпно след предаване на работата.</p>;
  }
  if (selected.scoreState === "assignable") {
    return <Button variant="outline" size="sm" onClick={() => onScore?.(selected.id)}><Star /> Оцени</Button>;
  }
  if (selected.scoreState === "no-category") {
    return <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" /> Няма категория за оценяване</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex cursor-default items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
            <Lock className="size-3.5" /> Нямате права за оценяване
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          Не сте разпределени в журито за <span className="font-semibold">{selected.category}</span>.
          Оценяването е достъпно само за разпределено жури.
        </TooltipContent>
      </Tooltip>
      {onOpenJury && <Button variant="ghost" size="sm" onClick={onOpenJury}>Разпредели в Жури <ArrowRight /></Button>}
    </div>
  );
}

function factLabel(value: boolean | null) {
  return value === null ? "не е приложимо" : value ? "да" : "не";
}

function RosterFact({ value }: { value: boolean | null }) {
  if (value === null) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", value ? "bg-emerald-600" : "bg-red-600")} />
      {value ? "Да" : "Не"}
    </span>
  );
}

const QUICK_VIEW_TONES = {
  blue: {
    dot: "bg-sky-600",
    selected: "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300",
    count: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300",
  },
  green: {
    dot: "bg-emerald-600",
    selected: "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
    count: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300",
  },
  amber: {
    dot: "bg-amber-500",
    selected: "border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300",
    count: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300",
  },
  red: {
    dot: "bg-red-600",
    selected: "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
    count: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300",
  },
  redOutline: {
    dot: "border border-red-600 bg-transparent",
    selected: "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
    count: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300",
  },
  orange: {
    dot: "bg-orange-500",
    selected: "border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300",
    count: "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300",
  },
  violet: {
    dot: "bg-violet-500",
    selected: "border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300",
    count: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300",
  },
} as const;

function QuickViewButton({ label, tone, showDot = true, count, selected, onClick }: {
  label: string;
  tone: keyof typeof QUICK_VIEW_TONES;
  showDot?: boolean;
  count?: number;
  selected: boolean;
  onClick: () => void;
}) {
  const colors = QUICK_VIEW_TONES[tone];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? colors.selected : "text-muted-foreground",
      )}
    >
      {showDot && <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", colors.dot)} />}
      {label}
      {count !== undefined && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", selected ? colors.count : "bg-muted text-foreground")}>{count}</span>}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="max-w-[65%] whitespace-pre-wrap break-words text-right font-medium [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  );
}

const NONE = "__none__";

function FieldSelect({
  label,
  value,
  options,
  onChange,
  nullable = true,
  disabled = false,
}: {
  label: string;
  value: string | null | undefined;
  options: Record<string, string>;
  onChange: (value: string | null) => void;
  nullable?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select
        value={value || NONE}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {nullable && <SelectItem value={NONE}>— Няма —</SelectItem>}
          {value && !Object.hasOwn(options, value) && (
            <SelectItem value={value}>Текуща стойност</SelectItem>
          )}
          {Object.entries(options).map(([key, text]) => (
            <SelectItem key={key} value={key}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function registrationDefaults(r: RegistrationDto): RegistrationUpdate {
  return {
    participationRole: r.participationRole,
    categoryId: r.categoryId,
    subcategoryId: r.subcategoryId,
    grade: r.grade,
    schoolId: r.schoolId,
    region: r.region,
    settlement: r.settlement,
    diet: r.diet,
    tshirtSize: r.tshirtSize,
    tshirtGender: r.tshirtGender,
    guardianType: r.guardianType,
    parentName: r.parentName,
    parentPhoneNumber: r.parentPhoneNumber,
    guardianName: r.guardianName,
    guardianPhoneNumber: r.guardianPhoneNumber,
    guardianSubject: r.guardianSubject,
    transportationType: r.transportationType,
    transportationOptions: r.transportationOptions,
    accommodationType: r.accommodationType,
    payment: r.payment,
  };
}

const TEXT_FIELDS = [
  ["region", "Област"],
  ["settlement", "Населено място"],
  ["parentName", "Име на родител"],
  ["parentPhoneNumber", "Телефон на родител"],
  ["guardianName", "Име на придружител"],
  ["guardianPhoneNumber", "Телефон на придружител"],
] as const;

const PROFILE_LABELS: Record<
  Exclude<keyof ParticipantProfileDto, "id">,
  string
> = {
  username: "Потребителско име",
  email: "Имейл",
  phone: "Телефон",
  name: "Име",
  givenName: "Собствено име",
  middleName: "Бащино име",
  familyName: "Фамилия",
  birthdate: "Дата на раждане",
  gender: "Пол",
  githubUsername: "GitHub",
  discordId: "Discord профил",
  avatar: "Снимка на профила",
  customData: "Допълнителни данни",
};

/** The read-only personal-data box; the name and other fields are edited, not listed. */
const PROFILE_VIEW_FIELDS = ["email", "phone", "birthdate", "gender", "githubUsername", "discordId"] as const;

const EDITABLE_PROFILE_FIELDS = ["givenName", "middleName", "familyName", "birthdate", "gender"] as const;
type EditableProfileField = (typeof EDITABLE_PROFILE_FIELDS)[number];
type ProfileDraft = Record<EditableProfileField, string>;

function ProfileDetailsEditor({ profile, disabled, canEdit, onSave }: {
  profile: ParticipantProfileDto;
  disabled: boolean;
  canEdit: boolean;
  onSave: (input: AdminParticipantProfileUpdate) => Promise<void>;
}) {
  const baseline: ProfileDraft = {
    givenName: profile.givenName ?? "",
    middleName: profile.middleName ?? "",
    familyName: profile.familyName ?? "",
    birthdate: profile.birthdate ?? "",
    gender: profile.gender ?? "",
  };
  const [draft, setDraft] = useState<ProfileDraft>(baseline);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = Object.fromEntries(
    EDITABLE_PROFILE_FIELDS.filter((key) => draft[key].trim() !== baseline[key]).map((key) => [key, draft[key].trim()]),
  ) as AdminParticipantProfileUpdate;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Object.keys(changes).length === 0) return;
    if (Object.values(changes).some((value) => !value)) {
      setError("Променените полета не могат да бъдат празни.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(changes);
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Неуспешно запазване на личните данни.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      {canEdit && !editing && (
        <Button type="button" className="h-10 w-full font-semibold shadow-sm" disabled={disabled} onClick={() => setEditing(true)}>
          <Pencil className="size-4" /> Редактирай лични данни
        </Button>
      )}
      {editing ? (
        <form className="space-y-4 rounded-lg border bg-white p-4" onSubmit={submit}>
          <p className="text-xs text-muted-foreground">Корекциите се записват в профила на участника в Logto.</p>
          {(["givenName", "middleName", "familyName"] as const).map((key) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`profile-${key}`}>{PROFILE_LABELS[key]}</Label>
              <Input
                id={`profile-${key}`}
                value={draft[key]}
                maxLength={32}
                disabled={disabled || saving}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              />
            </div>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-gender">Пол</Label>
              <Select
                value={draft.gender || undefined}
                onValueChange={(value) => setDraft((current) => ({ ...current, gender: value }))}
                disabled={disabled || saving}
              >
                <SelectTrigger id="profile-gender" className="w-full"><SelectValue placeholder="Изберете пол" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">Жена</SelectItem>
                  <SelectItem value="male">Мъж</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-birthdate">Дата на раждане</Label>
              <Input
                id="profile-birthdate"
                type="date"
                value={draft.birthdate}
                disabled={disabled || saving}
                onChange={(event) => setDraft((current) => ({ ...current, birthdate: event.target.value }))}
              />
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={disabled || saving || Object.keys(changes).length === 0}>
              {saving ? "Запазване…" : "Запази промените"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => {
              setDraft(baseline);
              setError(null);
              setEditing(false);
            }}>Отказ</Button>
          </div>
        </form>
      ) : (
        <dl className="divide-y">
          {PROFILE_VIEW_FIELDS.map((key) => (
            <Row
              key={key}
              label={PROFILE_LABELS[key]}
              value={key === "gender"
                ? (GENDER_LABELS[profile.gender ?? ""] ?? profile.gender ?? "—")
                : String(profile[key] ?? "—")}
            />
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * Who accompanies the participant. A linked account (`ops.guardian`) wins;
 * otherwise the name and phone typed into the registration — the parent's for
 * `parent`, the companion's for `teacher` / `other`.
 */
function guardianSummary(
  r: RegistrationDto,
  linked: OperationalParticipantDto["guardian"],
): string {
  const type = r.guardianType ? GUARDIAN_TYPE_LABELS[r.guardianType] : null;
  const typed =
    r.guardianType === "parent"
      ? { name: r.parentName, phone: r.parentPhoneNumber }
      : r.guardianType === "teacher" || r.guardianType === "other"
        ? { name: r.guardianName, phone: r.guardianPhoneNumber }
        : { name: null, phone: null };
  const name = linked?.name ?? typed.name;
  const phone = linked?.phone ?? typed.phone;
  const who = [name, phone].filter(Boolean).join(" · ");
  if (!type) return who || "—";
  return who ? `${type} · ${who}` : type;
}

function ParticipantDetails({
  selected,
  updating,
  categories,
  subcategories,
  schools,
  transportOptions,
  principal,
  ...actions
}: ParticipantDetailsProps & {
  selected: AdminParticipant & { registration: RegistrationWithAttendanceDto };
  updating: boolean;
}) {
  const [baseline, setBaseline] = useState(() =>
    registrationDefaults(selected.registration),
  );
  const [draft, setDraft] = useState(baseline);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const disabled = updating || saving || !canManageRegistrations(principal);
  function setField<K extends keyof RegistrationUpdate>(
    key: K,
    value: RegistrationUpdate[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  const r = selected.registration;
  const ops = selected.operational;
  const needsAccommodation = draft.accommodationType === "organized";
  const needsTransport =
    draft.transportationType === "organized_sofia" ||
    draft.transportationType === "organized_plovdiv";
  const [sharedPayment, setSharedPayment] = useState(
    () =>
      Boolean(baseline.payment?.all) ||
      (!baseline.payment?.accommodation && !baseline.payment?.transport),
  );
  const paymentServices: ("all" | "accommodation" | "transport")[] =
    needsAccommodation && needsTransport && sharedPayment
      ? ["all"]
      : [
          ...(needsAccommodation ? ["accommodation" as const] : []),
          ...(needsTransport ? ["transport" as const] : []),
        ];

  function paymentInfoFor(service: "all" | "accommodation" | "transport") {
    return (
      draft.payment?.[service] ??
      (service === "all"
        ? (draft.payment?.accommodation ?? draft.payment?.transport)
        : draft.payment?.all) ??
      null
    );
  }

  function setPaymentInfo(
    service: "all" | "accommodation" | "transport",
    info: PaymentInfo | null,
  ) {
    const payment: NonNullable<RegistrationDto["payment"]> = {};
    for (const activeService of paymentServices)
      payment[activeService] = paymentInfoFor(activeService);
    payment[service] = info;
    setField("payment", payment);
  }

  return (
    <>
      <DetailSection title="Лични данни">
        {selected.profile ? (
          <ProfileDetailsEditor
            key={`${selected.profile.id}:${selected.profile.givenName}:${selected.profile.middleName}:${selected.profile.familyName}:${selected.profile.birthdate}:${selected.profile.gender}`}
            profile={selected.profile}
            disabled={disabled}
            canEdit={canManageRegistrations(principal)}
            onSave={(input) => actions.onSaveProfile(selected.id, input)}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Профилът не е достъпен.
          </p>
        )}
      </DetailSection>

      {ops ? (
        <DetailSection title="Логистика и настаняване · подробности">
          <dl className="divide-y">
            <Row label="Придружител" value={guardianSummary(r, ops.guardian)} />
            <Row label="Училище" value={ops.school?.name ?? "—"} />
            <Row label="Пътуваща група" value={ops.travelGroup?.name ?? "—"} />
            <Row label="Хотел" value={ops.hotel?.name ?? "—"} />
            <Row label="Стая" value={ops.room?.label ?? "—"} />
            <Row label="Автобус" value={ops.bus?.name ?? "—"} />
            <Row
              label="Качване в автобуса"
              value={
                ops.logistics.boardedAt
                  ? new Date(ops.logistics.boardedAt).toLocaleString("bg-BG")
                  : "—"
              }
            />
            <Row
              label="Пристигане"
              value={
                ops.logistics.arrivedAt
                  ? new Date(ops.logistics.arrivedAt).toLocaleString("bg-BG")
                  : "—"
              }
            />
            <Row
              label="Баджът е получен на"
              value={
                ops.logistics.badgeIssuedAt
                  ? new Date(ops.logistics.badgeIssuedAt).toLocaleString(
                      "bg-BG",
                    )
                  : "—"
              }
            />
          </dl>
          <fieldset disabled={actions.logisticsUpdating} className="space-y-4">
            <Toggle
              label="Ще присъства"
              checked={ops.logistics.willAttend}
              disabled={!canWriteAttendanceIntent(principal)}
              onChange={(value) =>
                actions.onAttendanceIntentChange(selected.id, value)
              }
            />
            <Toggle
              label="Качен в автобуса"
              checked={Boolean(ops.logistics.boardedAt)}
              disabled={!canManageBoarding(principal) || !ops.logistics.willAttend}
              onChange={(value) => actions.onBoardingChange(selected.id, value)}
            />
            <Toggle
              label="Получен бадж"
              checked={Boolean(ops.logistics.badgeIssuedAt)}
              disabled={!canManageArrivals(principal)}
              onChange={(value) => actions.onBadgeChange(selected.id, value)}
            />
            <FieldSelect
              label="Пристигане на участника"
              value={ops.logistics.status}
              options={ARRIVAL_STATUS_LABELS}
              nullable={false}
              disabled={!canManageArrivals(principal)}
              onChange={(value) =>
                actions.onArrivalChange(selected.id, value as ArrivalStatus)
              }
            />
            <FieldSelect
              label="Обаждане (настаняване)"
              value={ops.logistics.callStatus}
              options={CALL_STATUS_LABELS}
              nullable={false}
              disabled={!canWriteCallStatus(principal)}
              onChange={(value) =>
                actions.onCallStatusChange(selected.id, value as CallStatus)
              }
            />
            {/* Locked while „Няма да дойде“, as on the coach. */}
            <FieldSelect
              label="Обаждане (логистика)"
              value={ops.logistics.logisticsCallStatus}
              options={CALL_STATUS_LABELS}
              nullable={false}
              disabled={
                !canWriteLogisticsCallStatus(principal) || !ops.logistics.willAttend
              }
              onChange={(value) =>
                actions.onLogisticsCallStatusChange(selected.id, value as CallStatus)
              }
            />
            <FieldSelect
              label="Плащане на настаняването"
              value={ops.payment.accommodationStatus}
              options={PAYMENT_STATUS_LABELS}
              disabled={!canWritePayment(principal, "accommodationStatus")}
              onChange={(value) =>
                actions.onPaymentChange(selected.id, {
                  accommodationStatus: value as PaymentStatus | null,
                })
              }
            />
            <FieldSelect
              label="Транспорт, платен предварително"
              value={ops.payment.transportAdvanceStatus}
              options={PAYMENT_STATUS_LABELS}
              disabled={!canWritePayment(principal, "transportAdvanceStatus")}
              onChange={(value) =>
                actions.onPaymentChange(selected.id, {
                  transportAdvanceStatus: value as PaymentStatus | null,
                })
              }
            />
            <FieldSelect
              label="Транспорт, платен в автобуса"
              value={ops.payment.transportOnBusStatus}
              options={PAYMENT_STATUS_LABELS}
              disabled={!canWritePayment(principal, "transportOnBusStatus")}
              onChange={(value) =>
                actions.onPaymentChange(selected.id, {
                  transportOnBusStatus: value as PaymentStatus | null,
                })
              }
            />
          </fieldset>
          <StaffNote
            key={ops.logistics.note ?? ""}
            value={ops.logistics.note}
            disabled={
              actions.logisticsUpdating || !canWriteStaffNote(principal)
            }
            onSave={(value) => actions.onSaveNote(selected.id, value)}
          />
        </DetailSection>
      ) : (
        <DetailSection title="Логистика и настаняване · подробности">
          <p className="text-sm text-muted-foreground">
            Няма оперативни логистични данни за отказана регистрация.
          </p>
        </DetailSection>
      )}

      <DetailSection title="Данни и редакция на регистрацията">
        <dl className="divide-y">
          <Row label="Номер на участника" value={r.code} />
          <Row
            label="Дата на регистрация"
            value={new Date(r.createdAt).toLocaleString("bg-BG")}
          />
          <Row
            label="Последна промяна"
            value={new Date(r.updatedAt).toLocaleString("bg-BG")}
          />
          <Row label="Присъствие" value={r.attended ? "Да" : "Не"} />
          <Row
            label="Предадена работа"
            value={
              r.turnedInAt
                ? new Date(r.turnedInAt).toLocaleString("bg-BG")
                : "Не"
            }
          />
          <Row label="Статус" value={REGISTRATION_STATUS_LABELS[r.status]} />
        </dl>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (disabled || !dirty) return;
            // Only submit changed fields, so a staff edit does not overwrite
            // unrelated enrollment changes made since the participant was opened.
            const input = Object.fromEntries(
              Object.entries(draft).filter(
                ([key, value]) =>
                  JSON.stringify(value) !==
                  JSON.stringify(
                    baseline[key as keyof RegistrationUpdate],
                  ),
              ),
            ) as RegistrationUpdate;
            setSaving(true);
            try {
              await actions.onSaveRegistration(selected.id, input);
              setBaseline(draft);
            } catch {
              // The page reports the error. Keep the draft available for retry.
            } finally {
              setSaving(false);
            }
          }}
        >
          <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
            <FieldSelect
              label="Участва като"
              value={draft.participationRole}
              options={PARTICIPATION_ROLE_LABELS}
              nullable={false}
              onChange={(value) =>
                setField(
                  "participationRole",
                  value as RegistrationDto["participationRole"],
                )
              }
            />
            <FieldSelect
              label="Категория"
              value={draft.categoryId}
              options={Object.fromEntries(
                categories.map((c) => [c.id, c.name]),
              )}
              onChange={(value) => {
                setField("categoryId", value);
                setField("subcategoryId", null);
              }}
            />
            <FieldSelect
              label="Група по клас"
              value={draft.subcategoryId}
              options={Object.fromEntries(
                subcategories
                  .filter((s) => s.categoryId === draft.categoryId)
                  .map((s) => [s.id, s.name]),
              )}
              onChange={(value) => setField("subcategoryId", value)}
            />
            <label className="space-y-2 text-sm font-medium">
              <span>Клас</span>
              <Input
                type="number"
                step="1"
                value={draft.grade ?? ""}
                onChange={(event) =>
                  setField(
                    "grade",
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  )
                }
              />
            </label>
            <div className="space-y-2 sm:col-span-2">
              <Label>Училище</Label>
              <Combobox
                value={draft.schoolId ?? ""}
                onChange={(value) => setField("schoolId", value || null)}
                disabled={disabled}
                placeholder="Изберете училище…"
                searchPlaceholder="Търсене на училище…"
                options={[
                  { value: "", label: "— Без училище —" },
                  ...(draft.schoolId &&
                  !schools.some((school) => school.id === draft.schoolId)
                    ? [
                        {
                          value: draft.schoolId,
                          label: ops?.school?.name ?? "Текущото училище",
                        },
                      ]
                    : []),
                  ...schools.map((school) =>
                    schoolOption(
                      school,
                      `${school.fullName} · ${school.settlement}`,
                    ),
                  ),
                ]}
              />
            </div>
            {TEXT_FIELDS.map(([key, label]) => (
              <label key={key} className="space-y-2 text-sm font-medium">
                <span>{label}</span>
                <Input
                  value={draft[key] ?? ""}
                  onChange={(event) =>
                    setField(key, event.target.value || null)
                  }
                />
              </label>
            ))}
            <FieldSelect
              label="Храна"
              value={draft.diet}
              options={DIET_LABELS}
              onChange={(value) =>
                setField("diet", value as RegistrationDto["diet"])
              }
            />
            <FieldSelect
              label="Размер на тениска"
              value={draft.tshirtSize}
              options={Object.fromEntries(
                TSHIRT_SIZES.map((size) => [size, size.toUpperCase()]),
              )}
              onChange={(value) =>
                setField("tshirtSize", value as RegistrationDto["tshirtSize"])
              }
            />
            <FieldSelect
              label="Модел на тениска"
              value={draft.tshirtGender}
              options={GENDER_LABELS}
              onChange={(value) =>
                setField(
                  "tshirtGender",
                  value as RegistrationDto["tshirtGender"],
                )
              }
            />
            <FieldSelect
              label="Придружаване"
              value={draft.guardianType}
              options={{
                standalone: "Самостоятелно",
                teacher: "Учител",
                parent: "Родител",
                other: "Друг",
              }}
              onChange={(value) =>
                setField(
                  "guardianType",
                  value as RegistrationDto["guardianType"],
                )
              }
            />
            <FieldSelect
              label="Транспорт"
              value={draft.transportationType}
              options={TRANSPORTATION_LABELS}
              onChange={(value) =>
                setField(
                  "transportationType",
                  value as RegistrationDto["transportationType"],
                )
              }
            />
            <FieldSelect
              label="Настаняване"
              value={draft.accommodationType}
              options={ACCOMMODATION_LABELS}
              onChange={(value) =>
                setField(
                  "accommodationType",
                  value as RegistrationDto["accommodationType"],
                )
              }
            />
            {transportOptions
              .filter(
                (option) =>
                  option.transportationType === draft.transportationType ||
                  draft.transportationOptions?.[option.id],
              )
              .map((option) => (
                <FieldSelect
                  key={option.id}
                  label={option.label}
                  value={draft.transportationOptions?.[option.id]}
                  options={Object.fromEntries(
                    option.choices.map((choice) => [choice, choice]),
                  )}
                  onChange={(value) => {
                    const next = { ...draft.transportationOptions };
                    if (value) next[option.id] = value;
                    else delete next[option.id];
                    setField(
                      "transportationOptions",
                      Object.keys(next).length ? next : null,
                    );
                  }}
                />
              ))}
            {Object.entries(draft.transportationOptions ?? {})
              .filter(
                ([id]) => !transportOptions.some((option) => option.id === id),
              )
              .map(([id, value]) => (
                <label key={id} className="space-y-2 text-sm font-medium">
                  <span>Допълнителна информация за пътуването</span>
                  <Input
                    value={value}
                    onChange={(event) => {
                      const next = { ...draft.transportationOptions };
                      if (event.target.value) next[id] = event.target.value;
                      else delete next[id];
                      setField(
                        "transportationOptions",
                        Object.keys(next).length ? next : null,
                      );
                    }}
                  />
                </label>
              ))}
          </fieldset>
          <DetailSection title="Плащане и фактуриране">
            <fieldset disabled={disabled} className="space-y-4">
              {needsAccommodation && needsTransport && (
                <FieldSelect
                  label="Как се плащат транспортът и настаняването?"
                  value={sharedPayment ? "shared" : "separate"}
                  nullable={false}
                  options={{ shared: "Заедно", separate: "Поотделно" }}
                  onChange={(value) => {
                    const shared = value === "shared";
                    setField(
                      "payment",
                      shared
                        ? { all: paymentInfoFor("all") }
                        : {
                            accommodation: paymentInfoFor("accommodation"),
                            transport: paymentInfoFor("transport"),
                          },
                    );
                    setSharedPayment(shared);
                  }}
                />
              )}
              {paymentServices.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Не е заявен организиран транспорт или настаняване.
                </p>
              )}
              {paymentServices.map((service) => {
                const info = paymentInfoFor(service);
                const schoolPaysForStudent =
                  info?.payerType === "school" &&
                  draft.participationRole === "student";
                const showTransaction =
                  Boolean(info?.payerType) &&
                  info?.payerType !== "grant" &&
                  !schoolPaysForStudent;
                const showInvoice =
                  info?.payerType === "company" ||
                  (info?.payerType === "school" && !schoolPaysForStudent);
                const setInfo = (patch: Partial<NonNullable<typeof info>>) =>
                  setPaymentInfo(service, { ...info, ...patch });
                return (
                  <DetailSection
                    key={service}
                    title={
                      {
                        all: "Транспорт и настаняване",
                        accommodation: "Настаняване",
                        transport: "Транспорт",
                      }[service]
                    }
                    defaultOpen
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FieldSelect
                        label="Кой ще плати?"
                        value={info?.payerType}
                        options={{
                          ...PAYER_LABELS,
                          self: "Участникът или семейството",
                          company: "Фирма / организация",
                        }}
                        onChange={(value) =>
                          setInfo({
                            payerType: value as NonNullable<
                              typeof info
                            >["payerType"],
                          })
                        }
                      />
                      {showTransaction && (
                        <FieldSelect
                          label="Как ще се плати?"
                          value={info?.transactionType}
                          options={TRANSACTION_LABELS}
                          onChange={(value) =>
                            setInfo({
                              transactionType: value as NonNullable<
                                typeof info
                              >["transactionType"],
                            })
                          }
                        />
                      )}
                      {info?.payerType === "grant" && (
                        <label className="space-y-2 text-sm font-medium sm:col-span-2">
                          <span>Кой предоставя стипендията?</span>
                          <Input
                            value={info?.grantSource ?? ""}
                            onChange={(event) =>
                              setInfo({
                                grantSource: event.target.value || null,
                              })
                            }
                          />
                        </label>
                      )}
                      {showInvoice &&
                        (["eik", "name", "address", "vat", "mol"] as const).map(
                          (key) => (
                            <label
                              key={key}
                              className="space-y-2 text-sm font-medium"
                            >
                              <span>
                                {
                                  {
                                    eik: "ЕИК",
                                    name: "Име на организацията",
                                    address: "Адрес на организацията",
                                    vat: "Номер по ДДС",
                                    mol: "Материално отговорно лице",
                                  }[key]
                                }
                              </span>
                              <Input
                                value={info?.invoiceDetails?.[key] ?? ""}
                                onChange={(event) =>
                                  setInfo({
                                    invoiceDetails: {
                                      ...info?.invoiceDetails,
                                      [key]: event.target.value || null,
                                    },
                                  })
                                }
                              />
                            </label>
                          ),
                        )}
                    </div>
                    {schoolPaysForStudent && (
                      <p className="text-xs text-muted-foreground">
                        Плащането и фактурата се уреждат от училището.
                      </p>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!info}
                      onClick={() => setPaymentInfo(service, null)}
                    >
                      Изчисти данните за плащане
                    </Button>
                  </DetailSection>
                );
              })}
            </fieldset>
          </DetailSection>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={disabled || !dirty}>
              {saving ? "Запазване…" : "Запази регистрацията"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={updating || saving || !dirty}
              onClick={() => {
                const next = registrationDefaults(selected.registration);
                setDraft(next);
                setBaseline(next);
                setSharedPayment(
                  Boolean(next.payment?.all) ||
                    (!next.payment?.accommodation && !next.payment?.transport),
                );
              }}
            >
              Отмени промените
            </Button>
          </div>
        </form>
      </DetailSection>
    </>
  );
}

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
      {label}
    </label>
  );
}

/** Saves on blur, like the other logistics controls — no button of its own. */
function StaffNote({
  value,
  disabled,
  onSave,
}: {
  value: string | null;
  disabled: boolean;
  onSave: (value: string | null) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value ?? "");
  async function save() {
    if (disabled || draft === (value ?? "")) return;
    try {
      await onSave(draft.trim() || null);
    } catch {
      // The mutation reports the error and the draft remains available.
    }
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="admin-participant-note">Служебна бележка</Label>
      <Textarea
        id="admin-participant-note"
        value={draft}
        maxLength={2000}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
      />
    </div>
  );
}

function DetailSection({
  title,
  children,
  defaultOpen = false,
  className,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <details
      open={defaultOpen}
      className={cn(
        "rounded-lg border [&[open]>summary>svg]:rotate-180",
        className,
      )}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm font-bold hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="size-4 shrink-0 transition-transform" />
      </summary>
      <div className="space-y-4 border-t p-4">{children}</div>
    </details>
  );
}
