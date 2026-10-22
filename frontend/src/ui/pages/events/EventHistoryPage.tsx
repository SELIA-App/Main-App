import { AuditHistory } from "@/ui/components/audit/AuditHistory";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";

/** `/events/:slug/history` — the history of one event. */
export function EventHistoryPage() {
  const { eventId } = useScopedEvent();
  return <AuditHistory scope={{ kind: "event", eventId }} />;
}
