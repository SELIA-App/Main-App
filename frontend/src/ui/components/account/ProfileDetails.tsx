import { Info, Mail, Phone } from "lucide-react";
import type { ParticipantProfileDto } from "@/core/entities";

const GENDER_LABELS: Record<string, string> = { male: "Мъж", female: "Жена" };

/** Where participants ask for corrections to their personal details. */
const CONTACTS = [
  { label: "02 000 0000", href: "tel:+35920000000", icon: Phone },
  { label: "088 000 0000", href: "tel:+359880000000", icon: Phone },
  { label: "contact@example.org", href: "mailto:contact@example.org", icon: Mail },
];

/** "2008-05-01" → "01.05.2008" (birthdates are plain dates, no time zone). */
function formatBirthdate(value: string | null): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

/**
 * The participant's personal details, read-only: they are filled in once at
 * the first registration and only the organisers can correct them.
 */
export function ProfileDetails({
  profile,
  participantCode,
}: {
  profile: ParticipantProfileDto;
  participantCode: string | null | undefined;
}) {
  // One line per group, on a shared 3-column grid so the columns line up:
  // the code, then the three names together, then birthdate and gender.
  const rows: { label: string; value: string | null | undefined }[][] = [
    [{ label: "Код на участник", value: participantCode }],
    [
      { label: "Собствено име", value: profile.givenName },
      { label: "Бащино име", value: profile.middleName },
      { label: "Фамилия", value: profile.familyName },
    ],
    [
      { label: "Рождена дата", value: formatBirthdate(profile.birthdate) },
      {
        label: "Пол",
        value: profile.gender ? (GENDER_LABELS[profile.gender] ?? profile.gender) : null,
      },
    ],
  ];

  return (
    <div className="grid gap-5">
      <dl className="grid gap-4">
        {rows.map((row) => (
          <div key={row[0].label} className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
            {row.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-1 truncate font-medium" title={value ?? undefined}>
                  {value ? <span data-ph-mask>{value}</span> : <span className="font-normal text-muted-foreground">Не е попълнено</span>}
                </dd>
              </div>
            ))}
          </div>
        ))}
      </dl>
      <div className="flex gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p>
            Личните данни не могат да се променят оттук. Ако има грешка в тях,
            свържете се с нас:
          </p>
          <ul className="mt-1 space-y-0.5">
            {CONTACTS.map(({ label, href, icon: Icon }) => (
              <li key={href} className="flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <a href={href} className="underline-offset-2 hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
