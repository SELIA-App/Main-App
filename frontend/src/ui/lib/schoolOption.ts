import type { SchoolDto } from '@/core/entities';
import type { ComboboxOption } from '@/ui/components/ui/combobox';
import { normalizeSearchText } from '@/ui/lib/searchText';

/**
 * A school as a Combobox option: searchable by its short name too, which is
 * shown as a chip next to the label (unless it just repeats the full name).
 */
export function schoolOption(school: SchoolDto, label = school.fullName): ComboboxOption {
  const shortName = school.shortName?.trim();
  if (!shortName) return { value: school.id, label };
  return {
    value: school.id,
    label,
    keywords: [shortName],
    badge:
      normalizeSearchText(shortName) === normalizeSearchText(school.fullName)
        ? undefined
        : shortName
  };
}
