import { useSetPayment } from "@/application/accommodation";
import type { PaymentField, PaymentStatus } from "@/core/entities/accommodation";
import {
  PAYMENT_STATUS_LABELS,
  PAYMENT_UNSET_LABEL,
  paymentStatusesFor,
} from "./labels";

/**
 * One participant's payment-status dropdown for ONE field — extracted from
 * three call sites (ParticipantsPage's two payment columns, BoardingPage's one)
 * that each re-derived the same behaviour, not just the same markup:
 *
 * - **Field isolation**: sends ONLY the field named by `field`
 *   (one of `accommodationStatus`, `transportAdvanceStatus`,
 *   `transportOnBusStatus`) — never two — so writing
 *   this control can never clobber the sibling payment field on the same row
 *   (the hotel desk and the coach conductor own different fields and must
 *   not race each other; see `useSetPayment`'s doc in
 *   `application/accommodation.ts`). The empty option sends `null` (clears
 *   the field), never an omitted key.
 * - **Pending state**: owns its own `useSetPayment` mutation instance rather
 *   than sharing one hoisted to the page. Each call site previously had to
 *   track a page-level `Set` of in-flight registration ids per field, because
 *   one shared `useMutation()` instance's `.isPending` would otherwise
 *   disable every row's dropdown while any single row's write was in flight.
 *   One `useSetPayment` instance per rendered cell makes `mutation.isPending`
 *   correct on its own — the row this write belongs to is the only row that
 *   disables.
 *
 * Only the statuses that apply to `field` are offered (no one-way fares for
 * accommodation); a stored value outside that list still shows, so it is
 * never silently replaced.
 *
 * `scopeDisabled` renders the control disabled (not hidden) when the
 * principal's permissions don't cover this field of `PATCH …/payment` — see
 * `canWritePayment`
 * in `scopes.ts` — so a bookmarked URL held by a principal without that scope
 * shows a disabled control instead of a live one that 403s.
 */
export function PaymentSelect({
  eventId,
  registrationId,
  field,
  value,
  scopeDisabled,
}: {
  eventId: string;
  registrationId: string;
  field: PaymentField;
  value: PaymentStatus | null;
  scopeDisabled?: boolean;
}) {
  const setPayment = useSetPayment(eventId);
  const options = paymentStatusesFor(field);
  if (value !== null && !options.includes(value)) options.push(value);
  return (
    <select
      className="w-full rounded-md border border-input bg-background px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-60"
      value={value ?? ""}
      disabled={scopeDisabled || setPayment.isPending}
      onChange={(e) => {
        setPayment.mutate({
          registrationId,
          [field]: (e.target.value || null) as PaymentStatus | null,
        });
      }}
    >
      <option value="">{PAYMENT_UNSET_LABEL}</option>
      {options.map((p) => (
        <option key={p} value={p}>
          {PAYMENT_STATUS_LABELS[p]}
        </option>
      ))}
    </select>
  );
}
