import type { ReactNode } from "react";
import type { EventParticipant } from "@/core/entities";
import type { OperationalParticipantDto } from "@/core/entities/accommodation";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import {
  DIET_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  dash,
  genderLabel,
  paymentLabel,
} from "./labels";

function DefItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

/**
 * `Картон на участник` (Task 19) — opened by the ДЕЙСТВИЯ column's Детайли
 * button. Reproduces legacy's layout: name heading, then the two-column
 * definition list grouped as legacy had it, then the invoice block.
 *
 * Two data sources, joined by the caller (see `useParticipantActionsColumn`):
 * `row` is the page's own `OperationalParticipantDto` (hotel/room/group/
 * guardian/payment — server-side joined, already on every row screen) and
 * `full` is the richer `EventParticipant` from `useEventParticipants`
 * (registration-side enrollment fields + the Logto profile). Neither alone
 * carries everything the card needs.
 */
export function ParticipantCardSheet({
  row,
  full,
  categoryName,
  onOpenChange,
}: {
  row: OperationalParticipantDto | null;
  full: EventParticipant | undefined;
  categoryName: (id: string | null) => string;
  onOpenChange: (open: boolean) => void;
}) {
  const open = row !== null;
  const registration = full?.registration;
  const participant = full?.participant;

  const accommodation = row?.hotel
    ? row.room
      ? `${row.hotel.name}, стая ${row.room.label}`
      : row.hotel.name
    : "—";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-lg"
      >
        <SheetHeader>
          <SheetTitle>{dash(participant?.name ?? row?.participant?.name)}</SheetTitle>
          <SheetDescription>
            Картон на участник · {dash(row?.registration.code)}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-6">
          {!row || !full ? (
            <p className="py-6 text-sm text-muted-foreground">Зареждане…</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <DefItem label="Училище" value={dash(row.school?.name)} />
                  <DefItem label="Град" value={dash(row.school?.settlement)} />
                  <DefItem label="Клас" value={dash(registration?.grade)} />
                  <DefItem
                    label="Категория"
                    value={categoryName(registration?.categoryId ?? null)}
                  />
                  <DefItem label="Група" value={dash(row.travelGroup?.name)} />
                </div>
                <div className="space-y-3">
                  <DefItem label="Телефон" value={dash(participant?.phone)} />
                  <DefItem label="Имейл" value={dash(participant?.email)} />
                  <DefItem label="Пол" value={genderLabel(participant?.gender ?? null)} />
                  <DefItem label="Дата на раждане" value={dash(participant?.birthdate)} />
                </div>
              </div>

              <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <DefItem
                    label="Храна"
                    value={registration?.diet ? DIET_LABELS[registration.diet] : "—"}
                  />
                  <DefItem
                    label="Размер на тениска"
                    value={
                      registration?.tshirtSize
                        ? TSHIRT_LABELS[registration.tshirtSize]
                        : "—"
                    }
                  />
                  <DefItem label="Придружител" value={dash(row.guardian?.name)} />
                </div>
                <div className="space-y-3">
                  <DefItem
                    label="Транспорт"
                    value={
                      registration?.transportationType
                        ? TRANSPORT_LABELS[registration.transportationType]
                        : "—"
                    }
                  />
                  <DefItem label="Настаняване" value={accommodation} />
                  <DefItem
                    label="Плащане"
                    value={paymentLabel(row.payment.accommodationStatus)}
                  />
                </div>
              </div>

              {/*
                Legacy's Бележки (free-text notes) section is deliberately
                omitted: there is no notes field anywhere in this API — the
                same gap that keeps the ДЕЙСТВИЯ column's Коментар button
                off this card. Recorded here, not silently dropped.
              */}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
