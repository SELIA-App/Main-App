import { Link } from "@tanstack/react-router";
import { BookOpen } from "lucide-react";

export function TaskGuideLink({
  articleSlug,
}: {
  articleSlug: "bus-boarding" | "bus-payments";
}) {
  return (
    <Link
      to="/guide/$articleSlug"
      params={{ articleSlug }}
      className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
    >
      <BookOpen className="size-4" aria-hidden="true" />
      Насоки за работа
    </Link>
  );
}
