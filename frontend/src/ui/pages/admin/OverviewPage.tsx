import type { ComponentType } from "react";
import { Link } from "@tanstack/react-router";
import { Calendar, CheckCircle2, Layers, Plus, Users } from "lucide-react";
import { useAdminEvents } from "@/application/events";
import { useEventTypes } from "@/application/eventTypes";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </span>
      </CardContent>
    </Card>
  );
}

export function OverviewPage() {
  const events = useAdminEvents();
  const types = useEventTypes();
  const openCount = (events.data ?? []).filter((e) => e.status === "open").length;

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Snapshot of the registration platform."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total events"
          value={events.isLoading ? "…" : (events.data?.length ?? 0)}
          icon={Calendar}
        />
        <StatCard
          label="Open now"
          value={events.isLoading ? "…" : openCount}
          icon={CheckCircle2}
        />
        <StatCard
          label="Event types"
          value={types.isLoading ? "…" : (types.data?.length ?? 0)}
          icon={Layers}
        />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-base">Quick actions</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/admin/events">
              <Plus className="h-4 w-4" /> Manage events
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/admin/catalog">
              <Layers className="h-4 w-4" /> Manage catalog
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/admin/participants">
              <Users className="h-4 w-4" /> View participants
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
