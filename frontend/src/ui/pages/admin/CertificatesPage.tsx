import { useMemo, useState } from "react";
import { Check, PenLine } from "lucide-react";
import { toast } from "sonner";
import { useQueries } from "@tanstack/react-query";
import { useCategories } from "@/application/events";
import { qk } from "@/application/queryKeys";
import {
  useAdminUpdateRegistration,
  useEventParticipants,
} from "@/application/registrations";
import { useSchools } from "@/application/schools";
import {
  isCancelledRegistrationStatus,
  type EventParticipant,
} from "@/core/entities";
import type { AdminRegistrationUpdate } from "@/core/ports";
import { gateways } from "@/services/container";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Button } from "@/ui/components/ui/button";
import { Card, CardContent } from "@/ui/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/components/ui/select";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { useScopedEvent } from "@/ui/hooks/useScopedEvent";
import { cn } from "@/lib/utils";

const ALL = "__all__";
type WrittenFilter = typeof ALL | "yes" | "no";

function displayName(p: EventParticipant): string {
  return (
    p.participant?.name ?? p.participant?.username ?? p.registration.logtoSubject
  );
}

/**
 * Worklist for the people writing certificates: every competing student with
 * their school, city and rank, plus the two flags they flip while working
 * (certificate written / must be handwritten).
 */
export function CertificatesPage() {
  const { eventId } = useScopedEvent();
  const participants = useEventParticipants(eventId || undefined);
  const categories = useCategories(eventId || undefined);
  const schools = useSchools();
  const update = useAdminUpdateRegistration(eventId);

  const [categoryId, setCategoryId] = useState<string>(ALL);
  const [written, setWritten] = useState<WrittenFilter>(ALL);

  // Rank comes from the scoring engine, one results call per scored category.
  const scored = (categories.data ?? []).filter((c) => c.scoreTemplate);
  const results = useQueries({
    queries: scored.map((c) => ({
      queryKey: qk.categoryResults(eventId, c.id),
      queryFn: () => gateways.scoringResults.categoryResults(eventId, c.id),
      enabled: Boolean(eventId),
    })),
  });
  const rankById = new Map(
    results.flatMap((r) =>
      (r.data?.results.participants ?? []).map(
        (p) => [p.registrationId, p.rank] as const,
      ),
    ),
  );

  const schoolById = useMemo(
    () => new Map((schools.data ?? []).map((s) => [s.id, s])),
    [schools.data],
  );
  const categoryName = new Map(
    (categories.data ?? []).map((c) => [c.id, c.name]),
  );

  const students = (participants.data ?? []).filter(
    (p) =>
      p.registration.categoryId &&
      !isCancelledRegistrationStatus(p.registration.status),
  );
  const writtenCount = students.filter(
    (p) => p.registration.certificateWritten,
  ).length;

  const rows = students
    .filter(
      (p) =>
        (categoryId === ALL || p.registration.categoryId === categoryId) &&
        (written === ALL ||
          p.registration.certificateWritten === (written === "yes")),
    )
    .map((p) => {
      const school = p.registration.schoolId
        ? schoolById.get(p.registration.schoolId)
        : undefined;
      return {
        p,
        name: displayName(p),
        category: categoryName.get(p.registration.categoryId!) ?? "—",
        school: school ? (school.shortName ?? school.fullName) : "—",
        city: p.registration.settlement ?? school?.settlement ?? "—",
        rank: rankById.get(p.registration.id) ?? null,
      };
    })
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category, "bg") ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        a.name.localeCompare(b.name, "bg"),
    );

  function toggle(id: string, input: AdminRegistrationUpdate) {
    update.mutate(
      { id, input },
      {
        onError: (e) =>
          toast.error(e instanceof Error ? e.message : "Неуспешна промяна"),
      },
    );
  }
  const pendingId = update.isPending ? update.variables?.id : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Събитие"
        title="Сертификати"
        description="Списък за писане на сертификати: класиране, училище и отметка за написан сертификат."
        actions={
          <span className="rounded-full bg-[color-mix(in_oklab,var(--success)_16%,transparent)] px-3 py-1 text-sm font-bold text-[var(--success)]">
            {writtenCount} / {students.length} написани
          </span>
        }
      />

      <div className="flex flex-wrap gap-3">
        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger className="w-56" aria-label="Категория">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Всички категории</SelectItem>
            {(categories.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={written}
          onValueChange={(v) => setWritten(v as WrittenFilter)}
        >
          <SelectTrigger className="w-56" aria-label="Написан сертификат">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Всички сертификати</SelectItem>
            <SelectItem value="no">Ненаписани</SelectItem>
            <SelectItem value="yes">Написани</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {participants.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : participants.isError ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-destructive">
            Неуспешно зареждане на участниците.
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Няма участници по тези филтри.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">ИД</th>
                  <th className="px-4 py-2 font-medium">Име</th>
                  <th className="px-4 py-2 font-medium">Град</th>
                  <th className="px-4 py-2 font-medium">Училище</th>
                  <th className="px-4 py-2 font-medium">Категория</th>
                  <th className="px-4 py-2 text-center font-medium">
                    Класиране
                  </th>
                  <th className="px-4 py-2 font-medium">
                    <span className="sr-only">Действия</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ p, name, category, school, city, rank }) => {
                  const r = p.registration;
                  const pending = pendingId === r.id;
                  return (
                    <tr
                      key={r.id}
                      className={cn(
                        "border-b",
                        r.certificateWritten &&
                          "bg-[color-mix(in_oklab,var(--success)_8%,transparent)]",
                      )}
                    >
                      <td className="px-4 py-2 font-mono tabular-nums">
                        {r.code}
                      </td>
                      <td className="px-4 py-2 font-medium">{name}</td>
                      <td className="px-4 py-2">{city}</td>
                      <td className="px-4 py-2">{school}</td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {category}
                      </td>
                      <td className="px-4 py-2 text-center">
                        <span className="inline-flex min-w-10 justify-center rounded-md bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] px-2 py-1 text-base font-black tabular-nums text-primary">
                          {rank ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant={
                              r.handwrittenCertificate ? "default" : "outline"
                            }
                            disabled={pending}
                            aria-pressed={r.handwrittenCertificate}
                            onClick={() =>
                              toggle(r.id, {
                                handwrittenCertificate:
                                  !r.handwrittenCertificate,
                              })
                            }
                          >
                            <PenLine /> Ръкописен
                          </Button>
                          <Button
                            size="sm"
                            variant={
                              r.certificateWritten ? "default" : "outline"
                            }
                            disabled={pending}
                            aria-pressed={r.certificateWritten}
                            onClick={() =>
                              toggle(r.id, {
                                certificateWritten: !r.certificateWritten,
                              })
                            }
                          >
                            <Check />{" "}
                            {r.certificateWritten ? "Написан" : "Маркирай написан"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
