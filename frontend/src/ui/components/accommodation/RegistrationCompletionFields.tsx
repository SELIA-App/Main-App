import type { CompletionProfileDto } from "@/core/entities/accommodation";
import { DIET_LABELS, TSHIRT_SIZES, type Diet, type GuardianType } from "@/core/entities";
import { isAtLeastAge } from "@/lib/datetime";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import {
  labelAfterCategoryChange,
  labelRequired,
  labelsOfCategory,
} from "@/ui/lib/categoryLabels";
import { mainCategories } from "@/ui/lib/mainCategories";
import {
  GRADES,
  withCompanion,
  type CompletionDraft,
} from "@/ui/lib/registrationCompletion";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label} <span className="text-destructive">*</span>
      </Label>
      {children}
    </div>
  );
}

function Choice<T extends string>({
  id,
  value,
  placeholder,
  options,
  disabled,
  onChange,
}: {
  id: string;
  value: T | "";
  placeholder: string;
  options: [T, string][];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map(([option, label]) => (
          <SelectItem key={option} value={option}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The rest of a registration (ADR 0011): the profile fields the profile has
 * none of, then the category, T-shirt, diet, parent and companion. Shared by
 * the Registry's Substitution and the completion of an Incomplete
 * registration.
 */
export function RegistrationCompletionFields({
  draft,
  onChange,
  profile,
  organised,
  categories,
  disabled,
}: {
  draft: CompletionDraft;
  onChange: (draft: CompletionDraft) => void;
  profile: Partial<CompletionProfileDto>;
  organised: boolean;
  categories: {
    id: string;
    name: string;
    additionalOnly?: boolean;
    labels?: { id: string; name: string }[];
  }[];
  disabled?: boolean;
}) {
  const set = <K extends keyof CompletionDraft>(key: K, value: CompletionDraft[K]) =>
    onChange({ ...draft, [key]: value });
  const birthdate = profile.birthdate || draft.birthdate;
  const adult = birthdate ? isAtLeastAge(birthdate, 18) : false;
  const askProfile = !profile.middleName || !profile.birthdate || !profile.gender;

  return (
    <div className="space-y-4">
      {askProfile ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {!profile.middleName ? (
            <Field id="completion-middleName" label="Презиме">
              <Input
                id="completion-middleName"
                value={draft.middleName}
                onChange={(e) => set("middleName", e.target.value)}
                disabled={disabled}
              />
            </Field>
          ) : null}
          {!profile.birthdate ? (
            <Field id="completion-birthdate" label="Рождена дата">
              <Input
                id="completion-birthdate"
                type="date"
                value={draft.birthdate}
                onChange={(e) => set("birthdate", e.target.value)}
                disabled={disabled}
              />
            </Field>
          ) : null}
          {!profile.gender ? (
            <Field id="completion-gender" label="Пол">
              <Choice
                id="completion-gender"
                value={draft.gender}
                placeholder="Изберете пол"
                options={[
                  ["male", "Мъж"],
                  ["female", "Жена"],
                ]}
                disabled={disabled}
                onChange={(gender) =>
                  onChange({
                    ...draft,
                    gender,
                    tshirtGender: draft.tshirtGender || gender,
                  })
                }
              />
            </Field>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field id="completion-grade" label="Клас">
          <Choice
            id="completion-grade"
            value={draft.grade}
            placeholder="Изберете клас"
            options={GRADES.map((g) => [String(g), `${g} клас`])}
            disabled={disabled}
            onChange={(grade) => set("grade", grade)}
          />
        </Field>
        <Field id="completion-category" label="Категория">
          <Choice
            id="completion-category"
            value={draft.categoryId}
            placeholder="Изберете категория"
            options={mainCategories(categories).map((c) => [c.id, c.name])}
            disabled={disabled}
            onChange={(categoryId) =>
              // A label belongs to one category: a new category clears the choice.
              onChange({
                ...draft,
                categoryId,
                categoryLabelId: labelAfterCategoryChange(
                  categories,
                  categoryId,
                  draft.categoryLabelId,
                ),
              })
            }
          />
        </Field>
        {labelRequired(categories, draft.categoryId) ? (
          <Field id="completion-label" label="Етикет">
            <Choice
              id="completion-label"
              value={draft.categoryLabelId}
              placeholder="Изберете етикет"
              options={labelsOfCategory(categories, draft.categoryId).map((l) => [
                l.id,
                l.name,
              ])}
              disabled={disabled}
              onChange={(label) => set("categoryLabelId", label)}
            />
          </Field>
        ) : null}
        <Field id="completion-tshirt" label="Тениска">
          <Choice
            id="completion-tshirt"
            value={draft.tshirtSize}
            placeholder="Размер"
            options={TSHIRT_SIZES.map((size) => [size, size.toUpperCase()])}
            disabled={disabled}
            onChange={(size) => set("tshirtSize", size)}
          />
        </Field>
        <Field id="completion-tshirt-cut" label="Кройка на тениската">
          <Choice
            id="completion-tshirt-cut"
            value={draft.tshirtGender}
            placeholder="Кройка"
            options={[
              ["male", "Мъжка"],
              ["female", "Женска"],
            ]}
            disabled={disabled}
            onChange={(cut) => set("tshirtGender", cut)}
          />
        </Field>
        {organised ? (
          <Field id="completion-diet" label="Хранителен режим">
            <Choice
              id="completion-diet"
              value={draft.diet}
              placeholder="Изберете режим"
              options={Object.entries(DIET_LABELS) as [Diet, string][]}
              disabled={disabled}
              onChange={(diet) => set("diet", diet)}
            />
          </Field>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field id="completion-parent-name" label="Родител (имена)">
          <Input
            id="completion-parent-name"
            value={draft.parentName}
            onChange={(e) => set("parentName", e.target.value)}
            disabled={disabled}
          />
        </Field>
        <Field id="completion-parent-phone" label="Родител (телефон)">
          <Input
            id="completion-parent-phone"
            type="tel"
            value={draft.parentPhone}
            onChange={(e) => set("parentPhone", e.target.value)}
            disabled={disabled}
          />
        </Field>
      </div>

      <Field id="completion-guardian-type" label="Пътува с">
        <Choice
          id="completion-guardian-type"
          value={draft.guardianType}
          placeholder="Изберете"
          options={[
            ...(adult || draft.guardianType === "standalone"
              ? ([["standalone", "Сам"]] as [GuardianType, string][])
              : []),
            ["teacher", "Учител"],
            ["parent", "Родител"],
            ["other", "Друг придружител"],
          ]}
          disabled={disabled}
          onChange={(type) => set("guardianType", type)}
        />
      </Field>
      {withCompanion(draft.guardianType) ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field id="completion-guardian-name" label="Придружител (имена)">
            <Input
              id="completion-guardian-name"
              value={draft.guardianName}
              onChange={(e) => set("guardianName", e.target.value)}
              disabled={disabled}
            />
          </Field>
          <Field id="completion-guardian-phone" label="Придружител (телефон)">
            <Input
              id="completion-guardian-phone"
              type="tel"
              value={draft.guardianPhone}
              onChange={(e) => set("guardianPhone", e.target.value)}
              disabled={disabled}
            />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
