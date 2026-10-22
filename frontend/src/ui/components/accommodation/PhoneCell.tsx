import type { ReactNode } from "react";

/**
 * A `tel:` link for a phone number, or a fallback when there isn't one.
 *
 * Extracted from five identical inline sites (ParticipantsPage, InBusPage,
 * the logistics BoardingPage, RegistryPage ×2 — participant and guardian phone) that all
 * rendered `<a className="text-primary hover:underline" href={tel:…}>` by
 * hand. `fallback` defaults to the legacy `"—"` placeholder; pass `null` for
 * a site (like RegistryPage's guardian block) that renders nothing at all
 * when the phone is absent rather than a dash.
 */
export function PhoneCell({
  phone,
  fallback = "—",
}: {
  phone: string | null | undefined;
  fallback?: ReactNode;
}) {
  if (!phone) return <>{fallback}</>;
  return (
    <a className="text-primary hover:underline" href={`tel:${phone}`}>
      {phone}
    </a>
  );
}
