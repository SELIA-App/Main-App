import { Mail, Phone } from "lucide-react";
import { useMe, useMyProfile } from "@/application/me";

/** Shows which Logto account the user is signed in with (name/email/phone). */
export function AccountSummary() {
  const me = useMe();
  const profile = useMyProfile();
  const p = profile.data;
  const fullName =
    [p?.givenName, p?.familyName].filter(Boolean).join(" ") ||
    p?.name ||
    p?.username ||
    me.data?.subject ||
    "—";
  const initials =
    fullName && fullName !== "—" ? fullName.charAt(0).toUpperCase() : "?";

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/30 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary">
            {p?.avatar ? (
              <img src={p.avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </span>
          <div className="min-w-0">
            <div className="truncate font-semibold">
              {profile.isLoading ? "Зареждане…" : fullName}
            </div>
            <div className="text-xs text-muted-foreground">
              Влезли сте с този акаунт
            </div>
          </div>
        </div>

        {(p?.email || p?.phone) && (
          <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
            {p?.email && (
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{p.email}</span>
              </div>
            )}
            {p?.phone && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" />
                <span>{p.phone}</span>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">Продължете към профила.</p>
    </div>
  );
}
