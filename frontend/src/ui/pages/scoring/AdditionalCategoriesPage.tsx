import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useCategories } from "@/application/events";
import { canManageParticipations, useMe } from "@/application/me";
import { useAdditionalCategoriesLiveChanges } from "@/application/participations";
import { useParticipantRows } from "@/application/registrations";
import type { ParticipantRowDto } from "@/core/entities";
import { PARTICIPATION_ROLE_LABELS } from "@/core/entities/registration";
import { AdditionalCategories } from "@/ui/components/accommodation/AdditionalCategories";
import {
  OpsTable,
  type OpsTableGroups,
} from "@/ui/components/accommodation/OpsTable";
import { LeavingRing } from "@/ui/components/LeavingRing";
import { LiveRefreshIndicator } from "@/ui/components/LiveRefreshIndicator";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { FilterBar } from "@/ui/components/filters/FilterBar";
import { FilterSelect } from "@/ui/components/filters/ListFilters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useIsMobile } from "@/ui/hooks/use-mobile";
import { useLiveHighlight } from "@/ui/hooks/useLiveHighlight";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { matchesParticipant } from "@/ui/lib/participations";

const NO_SCHOOL = "__no_school__";

const schoolLabel = (school: NonNullable<ParticipantRowDto["basics"]["school"]>) =>
  school.settlement ? `${school.name}, ${school.settlement}` : school.name;

/**
 * „Допълнителни категории“: find a participant, listed under their school, and
 * add or remove the categories they take part in besides the main one.
 */
/**
 * The table ends at the window's bottom so only it scrolls, not the page; it
 * keeps at least this height (a handful of rows) on very short windows.
 */
const TABLE_MIN_HEIGHT = 240;

export function AdditionalCategoriesPage() {
  const isMobile = useIsMobile();
  const me = useMe();
  const allowed = canManageParticipations(me.data);
  const { eventId, isLoading: eventLoading } = useScopedEvent();
  const participants = useParticipantRows(eventId || undefined, allowed);
  const categories = useCategories(eventId || undefined);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [openId, setOpenId] = useState<string | null>(null);

  const categoryName = useMemo(
    () => new Map((categories.data ?? []).map((c) => [c.id, c.name])),
    [categories.data],
  );
  const mainName = (row: ParticipantRowDto) =>
    row.basics.categoryId ? (categoryName.get(row.basics.categoryId) ?? "—") : "—";

  const all = useMemo(
    () =>
      [...(participants.data?.participants ?? [])].sort((a, b) =>
        a.basics.code.localeCompare(b.basics.code, "bg", { numeric: true }),
      ),
    [participants.data],
  );
  const live = useLiveHighlight();
  const matches = (row: ParticipantRowDto) =>
    matchesParticipant(row, search, categoryId);
  // Changed by someone else while on screen: stays while highlighted.
  const rows = all.filter((row) => live.isKept(row.id) || matches(row));
  useEffect(() => live.setVisible(rows.map((row) => row.id)));
  const liveStatus = useAdditionalCategoriesLiveChanges(
    eventId,
    allowed && Boolean(participants.data),
    { onChanged: live.highlight },
  );
  const open = all.find((row) => row.id === openId) ?? null;

  // Schools by name; those without one last.
  const schools = new Map(
    rows.flatMap((row) =>
      row.basics.school
        ? [[row.basics.school.id, schoolLabel(row.basics.school)] as const]
        : [],
    ),
  );
  const groups: OpsTableGroups<ParticipantRowDto> = {
    keyOf: (row) => row.basics.school?.id ?? NO_SCHOOL,
    order: [
      ...[...schools.keys()].sort((a, b) =>
        schools.get(a)!.localeCompare(schools.get(b)!, "bg"),
      ),
      NO_SCHOOL,
    ],
    label: (key) => schools.get(key) ?? "Без училище",
    extra: (_key, groupRows) => <Badge variant="neutral">{groupRows.length}</Badge>,
  };

  const columns: ColumnDef<ParticipantRowDto>[] = [
    {
      id: "code",
      header: "КОД",
      size: 96,
      accessorFn: (r) => r.basics.code,
      sortingFn: (a, b) =>
        a.original.basics.code.localeCompare(b.original.basics.code, "bg", {
          numeric: true,
        }),
      cell: ({ row }) => (
        <span className="font-mono font-medium tabular-nums">
          {row.original.basics.code}
        </span>
      ),
    },
    {
      id: "name",
      header: "ИМЕ",
      accessorFn: (r) => r.basics.shortName ?? "",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 font-medium">
          {row.original.basics.shortName || "—"}
          {live.isKept(row.original.id) && !matches(row.original) ? (
            <LeavingRing startedAt={live.startedAt(row.original.id)} />
          ) : null}
        </span>
      ),
    },
    {
      id: "grade",
      header: "КЛАС",
      size: 110,
      accessorFn: (r) => r.basics.grade ?? 0,
      cell: ({ row }) =>
        row.original.basics.grade ??
        PARTICIPATION_ROLE_LABELS[row.original.basics.participationRole] ??
        "—",
    },
    {
      id: "main",
      header: "ОСНОВНА КАТЕГОРИЯ",
      accessorFn: mainName,
    },
    {
      id: "additional",
      header: "ДОПЪЛНИТЕЛНИ КАТЕГОРИИ",
      accessorFn: (r) =>
        r.basics.additionalCategories.map((c) => c.name).join(", ") || "—",
    },
    {
      id: "actions",
      header: "",
      size: 130,
      enableSorting: false,
      cell: ({ row }) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpenId(row.original.id)}
        >
          Категории
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Оценяване"
        title="Допълнителни категории"
        description="Намерете участник по училище, код или име и добавете категориите, в които участва освен основната."
        badge={isMobile ? <LiveRefreshIndicator status={liveStatus} /> : undefined}
        actions={isMobile ? undefined : <LiveRefreshIndicator status={liveStatus} />}
      />

      <FilterBar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Търсене по код или име…",
        }}
      >
        <FilterSelect
          label="Категория"
          allLabel="Всички категории"
          value={categoryId}
          onChange={setCategoryId}
          options={(categories.data ?? []).map((c) => ({
            value: c.id,
            label: c.name,
          }))}
        />
      </FilterBar>

      {me.isLoading || eventLoading || participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : participants.isError ? (
        <p className="py-12 text-center text-sm text-destructive">
          Неуспешно зареждане на участниците.
        </p>
      ) : (
        <OpsTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          rowTint={(r) => (live.isHighlighted(r.id) ? "live-highlight-bg" : "")}
          rowOverlay={(r) => (live.isHighlighted(r.id) ? "live-highlight-ring" : "")}
          primaryColumnId="name"
          groups={groups}
          emptyLabel="Няма участници по тези филтри."
          fitToViewport
          fitMinHeight={TABLE_MIN_HEIGHT}
        />
      )}

      <Sheet
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>{open.basics.shortName || open.basics.code}</SheetTitle>
                <SheetDescription>
                  Код {open.basics.code} · Основна категория: {mainName(open)}
                </SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-4">
                <AdditionalCategories
                  eventId={eventId}
                  registrationId={open.id}
                  current={open.basics.additionalCategories.map((c) => ({
                    id: c.categoryId,
                    name: c.name,
                  }))}
                />
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
