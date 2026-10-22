import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { StatisticsPage } from "./StatisticsView";

export function EventStatisticsPage() {
  const { eventId, isLoading } = useScopedEvent();

  if (isLoading && !eventId) {
    return <Skeleton className="h-96 w-full" />;
  }

  return <StatisticsPage eventId={eventId} />;
}
