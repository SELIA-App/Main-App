import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Plus,
  Power,
  PowerOff,
  Search,
} from "lucide-react";
import {
  useCreateSchool,
  useSchoolTypes,
  useSchoolsQuery,
  useUpdateSchool,
} from "@/application/schools";
import type {
  CreateSchoolDto,
  SchoolDto,
  UpdateSchoolDto,
} from "@/core/entities";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";
import { Input } from "@/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { ConfirmDialog } from "@/ui/components/admin/ConfirmDialog";
import { SchoolFormDialog } from "./SchoolFormDialog";
import { schoolErrorMessage } from "./schoolErrors";
import type { SchoolOperationStatus } from "@/core/entities";

const OWNERSHIP_LABELS: Record<string, string> = {
  municipal: "Общинско",
  state: "Държавно",
  private: "Частно",
  spiritual: "Духовно",
  international_contract: "Международен договор",
};

const PAGE_SIZE = 50;

export function SchoolsTab({ hideHeader = false }: { hideHeader?: boolean }) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    SchoolOperationStatus | "all"
  >("all");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<SchoolDto | null>(null);
  const [deactivatingSchool, setDeactivatingSchool] =
    useState<SchoolDto | null>(null);

  // Debounce search by 300ms to avoid querying on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: schoolTypes = [] } = useSchoolTypes();
  const {
    data: allSchools = [],
    isLoading,
    isError: schoolsError,
  } = useSchoolsQuery({
    status: statusFilter,
    search: debouncedSearch.trim() || undefined,
    region: selectedRegion !== "all" ? selectedRegion : undefined,
    type: selectedType !== "all" ? selectedType : undefined,
  });

  const createMutation = useCreateSchool();
  const updateMutation = useUpdateSchool();

  // Extract distinct regions for the region filter dropdown
  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    for (const s of allSchools) {
      if (s.region) set.add(s.region);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "bg"));
  }, [allSchools]);

  // Client-side pagination to render max PAGE_SIZE DOM rows at once
  const totalCount = allSchools.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const paginatedSchools = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return allSchools.slice(start, start + PAGE_SIZE);
  }, [allSchools, currentPage]);

  const handleOpenCreate = () => {
    setEditingSchool(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (school: SchoolDto) => {
    setEditingSchool(school);
    setDialogOpen(true);
  };

  const handleToggleClick = (school: SchoolDto) => {
    if (school.operationStatus !== "active") {
      // Activating is not destructive, run directly.
      void updateMutation
        .mutateAsync({
          id: school.id,
          input: { operationStatus: "active" },
        })
        .catch((error: unknown) =>
          toast.error(schoolErrorMessage(error, "status")),
        );
    } else {
      // Opening confirmation dialog for deactivation
      setDeactivatingSchool(school);
    }
  };

  const handleConfirmDeactivation = async () => {
    if (!deactivatingSchool) return;
    try {
      await updateMutation.mutateAsync({
        id: deactivatingSchool.id,
        input: { operationStatus: "inactive" },
      });
      setDeactivatingSchool(null);
    } catch (error) {
      toast.error(schoolErrorMessage(error, "status"));
    }
  };

  const handleSubmitForm = async (data: CreateSchoolDto | UpdateSchoolDto) => {
    if (editingSchool) {
      await updateMutation.mutateAsync({
        id: editingSchool.id,
        input: data as UpdateSchoolDto,
      });
    } else {
      await createMutation.mutateAsync(data as CreateSchoolDto);
    }
  };

  return (
    <div className="space-y-6">
      {!hideHeader ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              Справочник училища
            </h2>
            <p className="text-sm text-muted-foreground">
              Общ списък на училищата за всички състезания. Редактирайте
              кратката форма и управлявайте активността.
            </p>
          </div>
          <Button onClick={handleOpenCreate} className="shrink-0">
            <Plus className="mr-2 h-4 w-4" />
            Ново училище
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button onClick={handleOpenCreate} className="shrink-0">
            <Plus className="mr-2 h-4 w-4" />
            Ново училище
          </Button>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">
            Филтри и търсене
          </CardTitle>
          <CardDescription>
            Търсете по име, кратка форма или населено място
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Търсене по име, кратко име, град, код, ЕИК..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>

            <div>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as SchoolOperationStatus | "all");
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Всички статуси" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Всички статуси</SelectItem>
                  <SelectItem value="active">Само активни</SelectItem>
                  <SelectItem value="temporarily_inactive">
                    Временно неактивни
                  </SelectItem>
                  <SelectItem value="inactive">Само деактивирани</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Select
                value={selectedRegion}
                onValueChange={(val) => {
                  setSelectedRegion(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Всички области" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Всички области</SelectItem>
                  {availableRegions.map((reg) => (
                    <SelectItem key={reg} value={reg}>
                      {reg}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Select
                value={selectedType}
                onValueChange={(val) => {
                  setSelectedType(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Всички типове" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Всички типове</SelectItem>
                  {schoolTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">Код по НЕИСПУО / ЕИК</TableHead>
              <TableHead className="min-w-[200px] max-w-[360px]">
                Пълно наименование
              </TableHead>
              <TableHead className="min-w-[120px] max-w-[180px]">
                Кратка форма
              </TableHead>
              <TableHead className="min-w-[120px] max-w-[180px]">
                Град / Област
              </TableHead>
              <TableHead className="min-w-[120px] max-w-[200px]">
                Тип / Собственост
              </TableHead>
              <TableHead className="w-[100px] text-center">Статус</TableHead>
              <TableHead className="w-[100px] text-right">Действия</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Skeleton className="h-5 w-16" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-48" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-28" />
                  </TableCell>
                  <TableCell className="text-center">
                    <Skeleton className="mx-auto h-5 w-16" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Skeleton className="ml-auto h-8 w-16" />
                  </TableCell>
                </TableRow>
              ))
            ) : schoolsError ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="h-32 text-center text-destructive"
                >
                  Училищата не можаха да бъдат заредени. Опитайте отново.
                </TableCell>
              </TableRow>
            ) : paginatedSchools.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="h-32 text-center text-muted-foreground"
                >
                  <Building2 className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  Няма намерени училища според избраните критерии.
                </TableCell>
              </TableRow>
            ) : (
              paginatedSchools.map((school) => {
                const isActive = school.operationStatus === "active";
                const statusLabel: Record<SchoolOperationStatus, string> = {
                  active: "Активно",
                  temporarily_inactive: "Временно неактивно",
                  inactive: "Деактивирано",
                };
                const ownershipName =
                  OWNERSHIP_LABELS[school.ownership] ?? school.ownership;

                return (
                  <TableRow
                    key={school.id}
                    className={!isActive ? "opacity-60 bg-muted/30" : undefined}
                  >
                    <TableCell className="font-mono text-sm tabular-nums">
                      <div>
                        {school.instid ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </div>
                      {school.eik && (
                        <div className="text-xs text-muted-foreground">
                          {school.eik}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[360px] font-medium">
                      <div className="truncate" title={school.fullName}>
                        {school.fullName}
                      </div>
                      {!isActive && (
                        <span className="text-xs text-muted-foreground">
                          ({statusLabel[school.operationStatus]} – не се
                          предлага при нови регистрации)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[180px]">
                      {school.shortName ? (
                        <Badge
                          variant="outline"
                          className="max-w-full truncate font-semibold"
                          title={school.shortName}
                        >
                          {school.shortName}
                        </Badge>
                      ) : (
                        <span className="text-xs italic text-muted-foreground">
                          Няма зададена
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[180px]">
                      <div
                        className="truncate text-sm font-medium"
                        title={school.settlement}
                      >
                        {school.settlement}
                      </div>
                      <div
                        className="truncate text-xs text-muted-foreground"
                        title={school.region}
                      >
                        {school.region}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <div className="truncate text-sm" title={school.type}>
                        {school.type}
                      </div>
                      <div
                        className="truncate text-xs text-muted-foreground"
                        title={ownershipName}
                      >
                        {ownershipName}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {isActive ? (
                        <Badge variant="success" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Активно
                        </Badge>
                      ) : (
                        <Badge variant="neutral" className="gap-1">
                          {statusLabel[school.operationStatus]}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEdit(school)}
                          title="Редактирай училище"
                        >
                          <Edit2 className="h-4 w-4" />
                          <span className="sr-only">Редактирай</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleClick(school)}
                          title={isActive ? "Деактивирай" : "Активирай"}
                          className={
                            isActive
                              ? "text-amber-600 hover:text-amber-700"
                              : "text-emerald-600 hover:text-emerald-700"
                          }
                        >
                          {isActive ? (
                            <PowerOff className="h-4 w-4" />
                          ) : (
                            <Power className="h-4 w-4" />
                          )}
                          <span className="sr-only">
                            {isActive ? "Деактивирай" : "Активирай"}
                          </span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {/* Pagination controls */}
        {totalCount > PAGE_SIZE && (
          <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 sm:flex-row text-sm text-muted-foreground">
            <div>
              Показване на {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, totalCount)} от {totalCount}{" "}
              училища
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Предишна
              </Button>
              <span className="text-xs font-medium px-2">
                Стр. {currentPage} от {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
              >
                Следваща
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <SchoolFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        school={editingSchool}
        types={schoolTypes}
        onSubmit={handleSubmitForm}
      />

      <ConfirmDialog
        open={deactivatingSchool !== null}
        onOpenChange={(open) => !open && setDeactivatingSchool(null)}
        title="Деактивиране на училище"
        description={`Сигурни ли сте, че искате да деактивирате "${deactivatingSchool?.fullName}"? То няма да се предлага в падащото меню за нови участници при регистрация.`}
        confirmLabel="Деактивирай"
        cancelLabel="Отказ"
        destructive={true}
        loading={updateMutation.isPending}
        onConfirm={handleConfirmDeactivation}
      />
    </div>
  );
}
