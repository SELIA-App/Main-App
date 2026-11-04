import { useEffect, useState } from "react";
import type {
  CreateSchoolDto,
  SchoolDto,
  SchoolOwnership,
  SchoolOperationStatus,
  UpdateSchoolDto,
} from "@/core/entities";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { Textarea } from "@/ui/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import { schoolErrorMessage } from "./schoolErrors";

interface SchoolFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  school?: SchoolDto | null;
  /** Types already in use, offered as suggestions; any text is accepted. */
  types: string[];
  onSubmit: (data: CreateSchoolDto | UpdateSchoolDto) => Promise<void>;
}

const OWNERSHIP_OPTIONS: { value: SchoolOwnership; label: string }[] = [
  { value: "municipal", label: "Общинско" },
  { value: "state", label: "Държавно" },
  { value: "private", label: "Частно" },
  { value: "spiritual", label: "Духовно" },
  { value: "international_contract", label: "Международен договор" },
];

/** Adds a school or edits one, in the side panel. */
export function SchoolFormSheet({
  open,
  onOpenChange,
  school,
  types,
  onSubmit,
}: SchoolFormSheetProps) {
  const isEdit = Boolean(school);

  const [instid, setInstid] = useState("");
  const [eik, setEik] = useState("");
  const [fullName, setFullName] = useState("");
  const [shortName, setShortName] = useState("");
  const [region, setRegion] = useState("");
  const [settlement, setSettlement] = useState("");
  const [ownership, setOwnership] = useState<SchoolOwnership>("municipal");
  const [type, setType] = useState("");
  const [registeredAddress, setRegisteredAddress] = useState("");
  const [activityAddress, setActivityAddress] = useState("");
  const [operationStatus, setOperationStatus] =
    useState<SchoolOperationStatus>("active");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    if (school) {
      setInstid(school.instid?.toString() ?? "");
      setEik(school.eik ?? "");
      setFullName(school.fullName);
      setShortName(school.shortName ?? "");
      setRegion(school.region);
      setSettlement(school.settlement);
      setOwnership(school.ownership);
      setType(school.type);
      setRegisteredAddress(school.registeredAddress ?? "");
      setActivityAddress(school.activityAddress ?? "");
      setOperationStatus(school.operationStatus);
    } else {
      setInstid("");
      setEik("");
      setFullName("");
      setShortName("");
      setRegion("");
      setSettlement("");
      setOwnership("municipal");
      setType("");
      setRegisteredAddress("");
      setActivityAddress("");
      setOperationStatus("active");
    }
    setError(null);
  }, [open, school]);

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
    if (!type.trim()) {
      setError("Моля, въведете тип на училището.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await onSubmit({
        instid: instidValue,
        eik: eik.trim() || null,
        fullName: fullName.trim(),
        shortName: shortName.trim() || null,
        region: region.trim(),
        settlement: settlement.trim(),
        ownership,
        type: type.trim(),
        registeredAddress: registeredAddress.trim() || null,
        activityAddress: activityAddress.trim() || null,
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {isEdit ? "Редакция на училище" : "Добавяне на училище"}
          </SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Актуализирайте данните за училището. Промените са видими в целия справочник."
              : "Въведете информацията за новото училище в общия справочник."}
          </SheetDescription>
        </SheetHeader>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col gap-4 px-4"
        >
          {error && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {school && (
            <div className="space-y-1.5">
              <div className="text-sm font-medium">ID</div>
              <p className="select-all break-all font-mono text-sm text-muted-foreground">
                {school.id}
              </p>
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
            <Label htmlFor="school-eik">ЕИК</Label>
            <Input
              id="school-eik"
              inputMode="numeric"
              placeholder="напр. 000670587"
              maxLength={16}
              value={eik}
              onChange={(e) => setEik(e.target.value)}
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
              <Input
                id="school-type"
                list="school-type-options"
                placeholder="напр. профилирана гимназия"
                maxLength={128}
                value={type}
                onChange={(e) => setType(e.target.value)}
                required
              />
              <datalist id="school-type-options">
                {types.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="school-registeredAddress">
              Седалище и адрес на управление
            </Label>
            <Textarea
              id="school-registeredAddress"
              rows={2}
              placeholder="напр. 2700 Благоевград, общ. Благоевград, обл. Благоевград, „Митрополит Борис“ № 2"
              value={registeredAddress}
              onChange={(e) => setRegisteredAddress(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="school-activityAddress">
              Основен адрес на дейността
            </Label>
            <Textarea
              id="school-activityAddress"
              rows={2}
              value={activityAddress}
              onChange={(e) => setActivityAddress(e.target.value)}
            />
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

          <SheetFooter className="-mx-4 flex-row justify-end gap-2 border-t bg-background">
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
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
