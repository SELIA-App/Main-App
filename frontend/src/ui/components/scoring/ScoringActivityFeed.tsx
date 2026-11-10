import type { ScoringActivity, ScoringChangeKind } from "@/application/scoring";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/ui/card";

const KIND_LABEL: Record<ScoringChangeKind, string> = {
  draft: "запази чернова за",
  finished: "приключи оценяването на",
  turned_in: "отбеляза предадена работа на",
  corrected: "коригира оценка за",
};

/** Someone whose name could not be looked up; never their account ID. */
const UNKNOWN_USER = "Неизвестен потребител";

const time = new Intl.DateTimeFormat("bg-BG", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Organizers' live feed of who changed what on the boards (newest first). */
export function ScoringActivityFeed({
  activity,
  participantNameOf,
}: {
  activity: ScoringActivity[];
  participantNameOf: (registrationId: string) => string | null;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Активност на живо</CardTitle>
        <CardDescription className="text-xs">
          Промените на журито и бюрото от момента на отваряне на страницата.
        </CardDescription>
      </CardHeader>
      <CardContent className="max-h-72 overflow-y-auto text-sm">
        {activity.length === 0 ? (
          <p className="text-muted-foreground">Все още няма промени.</p>
        ) : (
          <ul className="space-y-1.5">
            {activity.map((item) => {
              const participant = participantNameOf(item.registrationId);
              return (
                <li key={item.id} className="leading-snug">
                  <span className="mr-2 text-xs tabular-nums text-muted-foreground">
                    {time.format(item.at)}
                  </span>
                  <span className="font-medium">
                    {item.actorName ?? UNKNOWN_USER}
                  </span>{" "}
                  {KIND_LABEL[item.kind]}{" "}
                  <span className="font-mono">#{item.code}</span>
                  {participant ? ` · ${participant}` : ""}
                  {item.kind === "corrected" && item.jurySubject
                    ? ` (жури: ${item.juryName ?? UNKNOWN_USER})`
                    : ""}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
