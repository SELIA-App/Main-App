import type { ReactNode } from "react";
import type { EventParticipant } from "@/core/entities";
import type {
  CallStatus,
  OperationalParticipantDto,
} from "@/core/entities/accommodation";
import { GUARDIAN_TYPE_LABELS } from "@/core/entities/registration";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/ui/components/ui/sheet";
import {
  ACCOMMODATION_KIND_LABELS,
  AWAITING_PLACEMENT_LABEL,
  CALL_STATUS_LABELS,
  CALL_STATUS_TONE,
  DIET_LABELS,
  TRANSPORT_LABELS,
  TSHIRT_LABELS,
  dash,
  genderLabel,
  invoicesOf,
  payerSummary,
  paymentLabel,
} from "./labels";
import type { CallModule } from "./CallStatusField";
import { PhoneCell } from "./PhoneCell";
import { Button } from "@/ui/components/ui/button";
import { Pencil } from "lucide-react";
import { AdditionalCategoriesList } from "./AdditionalCategories";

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

/** A call in words, with the colour of the screen's round toggle. */
function CallStatusValue({ status }: { status: CallStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${CALL_STATUS_TONE[status]}`}
      />
      {CALL_STATUS_LABELS[status]}
    </span>
  );
}

/**
 * `Картон на участник` (Task 19) — opened by the ДЕЙСТВИЯ column's Детайли
 * button. Reproduces legacy's layout: name heading, then the two-column
 * definition list grouped as legacy had it, then the invoice block, then
 * the staff-only note (Бележки).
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
  onEdit,
  showAccommodationCall,
  callModule,
  showAdditionalCategories = false,
}: {
  row: OperationalParticipantDto | null;
  full: EventParticipant | undefined;
  categoryName: (id: string | null) => string;
  onOpenChange: (open: boolean) => void;
  /** Shows „Редактирай“ in the card (for those who may edit). */
  onEdit?: () => void;
  /** The desks' call status reaches only those with the Accommodation fields. */
  showAccommodationCall: boolean;
  /** The screen's own call, shown with its colour; the other one in words only. */
  callModule: CallModule;
  /**
   * Shows „Допълнителни категории“ (read-only; they change in the edit
   * sheet). Only the Registry turns it on; the participant list, rooms,
   * hotels and coach screens never show them.
   */
  showAdditionalCategories?: boolean;
}) {
  const open = row !== null;
  const registration = full?.registration;
  const participant = full?.participant;

  // `registration.payment` rides on the operational row itself, so "who
  // pays" and the invoice block don't depend on the `full` join.
  // One block for a shared answer, else one per service that asked for an
  // invoice — the two may name different companies.
  const invoices = invoicesOf(row?.registration.payment);
  const invoiceBlocks = (
    invoices.shared
      ? [["Фактура", invoices.accommodation] as const]
      : [
          ["Фактура за настаняване", invoices.accommodation] as const,
          ["Фактура за транспорт", invoices.transport] as const,
        ]
  ).filter(([, invoice]) => invoice !== null);

  // Own accommodation wins over the travel group's hotel; organised shows
  // where they stay on a second line, or that they await placement.
  const accommodationType = row?.registration.accommodationType ?? null;
  const accommodation: ReactNode =
    accommodationType === "personal" ? (
      ACCOMMODATION_KIND_LABELS.personal
    ) : accommodationType === "organized" ? (
      <>
        <span className="block">{ACCOMMODATION_KIND_LABELS.organized}</span>
        <span className="block text-muted-foreground">
          {row?.hotel
            ? row.room
              ? `${row.hotel.name}, стая ${row.room.label}`
              : row.hotel.name
            : AWAITING_PLACEMENT_LABEL}
        </span>
      </>
    ) : (
      "—"
    );

  // The linked guardian, else the one named on the form (a standalone
  // participant has none), with their phone.
  const standalone = row?.registration.guardianType === "standalone";
  const guardianName =
    row?.guardian?.name ||
    (!standalone
      ? row?.registration.guardianName || row?.registration.parentName
      : null);
  const guardianPhone =
    row?.guardian?.phone ||
    (!standalone
      ? row?.registration.guardianPhoneNumber || row?.registration.parentPhoneNumber
      : null);
  const guardian: ReactNode = guardianName ? (
    <>
      <span className="block">{guardianName}</span>
      {guardianPhone ? <PhoneCell phone={guardianPhone} /> : null}
    </>
  ) : (
    "—"
  );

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
          {onEdit && row && full ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2 w-fit"
              onClick={onEdit}
            >
              <Pencil />
              Редактирай
            </Button>
          ) : null}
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
                  <DefItem label="Автобус" value={dash(row.bus?.name)} />
                </div>
                <div className="space-y-3">
                  <DefItem label="Телефон" value={dash(participant?.phone)} />
                  <DefItem label="Имейл" value={dash(participant?.email)} />
                  <DefItem label="Пол" value={genderLabel(participant?.gender ?? null)} />
                  <DefItem label="Дата на раждане" value={dash(participant?.birthdate)} />
                </div>
              </div>

              {showAdditionalCategories ? (
                // Read-only here: they change only in „Редактирай“.
                <AdditionalCategoriesList current={row.registration.additionalCategories} />
              ) : null}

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
                  <DefItem
                    label="Вид придружител"
                    value={
                      row.registration.guardianType
                        ? GUARDIAN_TYPE_LABELS[row.registration.guardianType]
                        : "—"
                    }
                  />
                  <DefItem label="Придружител" value={guardian} />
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

              <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                <div className="space-y-3">
                  <DefItem
                    label="Кой плаща"
                    value={payerSummary(row.registration.payment)}
                  />
                  {showAccommodationCall ? (
                    <DefItem
                      label="Обаждане (настаняване)"
                      value={
                        callModule === "accommodation" ? (
                          <CallStatusValue status={row.logistics.callStatus} />
                        ) : (
                          CALL_STATUS_LABELS[row.logistics.callStatus]
                        )
                      }
                    />
                  ) : null}
                  <DefItem
                    label="Обаждане (логистика)"
                    value={
                      callModule === "logistics" ? (
                        <CallStatusValue status={row.logistics.logisticsCallStatus} />
                      ) : (
                        CALL_STATUS_LABELS[row.logistics.logisticsCallStatus]
                      )
                    }
                  />
                </div>
                {invoiceBlocks.map(([title, invoice]) => (
                  <div key={title} className="space-y-3">
                    <DefItem label={`${title} – фирма`} value={dash(invoice?.name)} />
                    <DefItem label="ЕИК" value={dash(invoice?.eik)} />
                    <DefItem label="ДДС №" value={dash(invoice?.vat)} />
                    <DefItem label="МОЛ" value={dash(invoice?.mol)} />
                    <DefItem label="Адрес" value={dash(invoice?.address)} />
                  </div>
                ))}
              </div>

              {/* Legacy's Бележки — the staff-only note (never shown to the
                  participant). Edited from the ДЕЙСТВИЯ column's Коментар. */}
              <div className="border-t border-border pt-4">
                <DefItem
                  label="Бележки"
                  value={
                    row.logistics.note ? (
                      <span className="whitespace-pre-wrap">{row.logistics.note}</span>
                    ) : (
                      "—"
                    )
                  }
                />
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
