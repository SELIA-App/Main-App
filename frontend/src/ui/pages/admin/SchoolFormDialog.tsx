import { useEffect, useState } from "react";
import type {
  CreateSchoolDto,
  SchoolDto,
  SchoolOwnership,
  SchoolOperationStatus,
  SchoolTypeDto,
  UpdateSchoolDto,
} from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { schoolErrorMessage } from "./schoolErrors";

interface SchoolFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  school?: SchoolDto | null;
  types: SchoolTypeDto[];
  typesLoading?: boolean;
  typesError?: boolean;
  onSubmit: (data: CreateSchoolDto | UpdateSchoolDto) => Promise<void>;
}

const OWNERSHIP_OPTIONS: { value: SchoolOwnership; label: string }[] = [
  { value: "municipal", label: "Общинско" },
  { value: "state", label: "Държавно" },
  { value: "private", label: "Частно" },
  { value: "spiritual", label: "Духовно" },
  { value: "international_contract", label: "Международен договор" },
];

export function SchoolFormDialog({
  open,
  onOpenChange,
  school,
  types,
  typesLoading = false,
  typesError = false,
  onSubmit,
}: SchoolFormDialogProps) {
  const isEdit = Boolean(school);

  const [instid, setInstid] = useState("");
  const [fullName, setFullName] = useState("");
  const [shortName, setShortName] = useState("");
  const [region, setRegion] = useState("");
  const [settlement, setSettlement] = useState("");
  const [ownership, setOwnership] = useState<SchoolOwnership>("municipal");
  const [typeId, setTypeId] = useState<string>("");
  const [operationStatus, setOperationStatus] =
    useState<SchoolOperationStatus>("active");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (school) {
      setInstid(school.instid?.toString() ?? "");
      setFullName(school.fullName);
      setShortName(school.shortName ?? "");
      setRegion(school.region);
      setSettlement(school.settlement);
      setOwnership(school.ownership);
      setTypeId(school.typeId);
      setOperationStatus(school.operationStatus);
    } else {
      setInstid("");
      setFullName("");
      setShortName("");
      setRegion("");
      setSettlement("");
      setOwnership("municipal");
      setTypeId("");
      setOperationStatus("active");
    }
    setError(null);
  }, [open, school]);

  // Populate the create form's initial type once the async catalog arrives,
  // without resetting any fields the user may already have started filling in.
  useEffect(() => {
    if (open && !school && !typeId && types[0]) {
      setTypeId(types[0].id);
    }
  }, [open, school, typeId, types]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const instidValue = Number(instid.trim());
    if (!/^\d+$/.test(instid.trim()) || instidValue <= 0) {
      setError(
        "Моля, въведете валиден код по НЕИСПУО (цяло положително число).",
      );
      return;
    }
    if (!fullName.trim()) {
      setError("Моля, въведете пълно наименование на училището.");
      return;
    }
    if (!region.trim()) {
      setError("Моля, въведете област.");
      return;
    }
    if (!settlement.trim()) {
      setError("Моля, въведете населено място.");
      return;
    }
    if (!typeId) {
      setError("Моля, изберете тип на училището.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await onSubmit({
        instid: instidValue,
        fullName: fullName.trim(),
        shortName: shortName.trim() || null,
        region: region.trim(),
        settlement: settlement.trim(),
        ownership,
        typeId,
        operationStatus,
      });
      onOpenChange(false);
    } catch (err) {
      setError(schoolErrorMessage(err, "save"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Редакция на училище" : "Добавяне на училище"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Актуализирайте данните за училището. Промените са видими в целия справочник."
              : "Въведете информацията за новото училище в общия справочник."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="school-instid">
              Код по НЕИСПУО <span className="text-destructive">*</span>
            </Label>
            <Input
              id="school-instid"
              inputMode="numeric"
              placeholder="напр. 2206409"
              value={instid}
              onChange={(e) => setInstid(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="school-fullName">
              Пълно име <span className="text-destructive">*</span>
            </Label>
            <Input
              id="school-fullName"
              placeholder="напр. Софийска математическа гимназия „Паисий Хилендарски“"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="school-shortName">Кратка форма</Label>
              <span className="text-xs text-muted-foreground">
                Използва се в стегнати списъци
              </span>
            </div>
            <Input
              id="school-shortName"
              placeholder="напр. СМГ „Паисий Хилендарски“"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="school-region">
                Област <span className="text-destructive">*</span>
              </Label>
              <Input
                id="school-region"
                placeholder="напр. София-град"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="school-settlement">
                Населено място <span className="text-destructive">*</span>
              </Label>
              <Input
                id="school-settlement"
                placeholder="напр. София"
                value={settlement}
                onChange={(e) => setSettlement(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="school-ownership">
                Форма на собственост <span className="text-destructive">*</span>
              </Label>
              <Select
                value={ownership}
                onValueChange={(val) => setOwnership(val as SchoolOwnership)}
              >
                <SelectTrigger id="school-ownership" className="w-full">
                  <SelectValue placeholder="Изберете собственост" />
                </SelectTrigger>
                <SelectContent>
                  {OWNERSHIP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="school-type">
                Тип училище <span className="text-destructive">*</span>
              </Label>
              <Select
                value={typeId}
                onValueChange={setTypeId}
                disabled={typesLoading || types.length === 0}
              >
                <SelectTrigger id="school-type" className="w-full">
                  <SelectValue
                    placeholder={
                      typesLoading
                        ? "Зареждане на типовете…"
                        : typesError
                          ? "Типовете не можаха да се заредят"
                          : "Изберете тип"
                    }
                  />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="start"
                  className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                >
                  {types.map((t) => (
                    <SelectItem
                      key={t.id}
                      value={t.id}
                      className="whitespace-normal"
                    >
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isEdit && (
            <div className="space-y-1.5">
              <Label htmlFor="school-status">Статус</Label>
              <Select
                value={operationStatus}
                onValueChange={(val) =>
                  setOperationStatus(val as SchoolOperationStatus)
                }
              >
                <SelectTrigger id="school-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">
                    Активно (предлага се при регистрация)
                  </SelectItem>
                  <SelectItem value="temporarily_inactive">
                    Временно неактивно (скрито при нови регистрации)
                  </SelectItem>
                  <SelectItem value="inactive">
                    Деактивирано (скрито при нови регистрации)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={loading}>
              {loading
                ? "Запазване..."
                : isEdit
                  ? "Запази промените"
                  : "Създай училище"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
