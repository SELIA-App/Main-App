import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Hard block on losing the connection. Half the app writes registrations, and a
 * form submitted against a dead network reads as "nothing happened" — which is
 * how a participant ends up registering twice. So rather than let anything be
 * clicked, we cover the app until the browser reports it is back online.
 */
export function OfflineOverlay() {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    // The events only fire on a *change*, so re-read the current state on mount.
    setOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="offline-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--destructive)] p-6 text-center text-white"
    >
      <div className="max-w-md space-y-4">
        <WifiOff className="mx-auto size-14" aria-hidden />
        <h1 id="offline-title" className="text-2xl font-extrabold">
          Няма връзка с интернет
        </h1>
        <p className="text-base leading-relaxed text-white/90">
          Приложението е спряно, докато връзката се възстанови, за да не се
          загубят или дублират данните ви. Проверете мрежата — щом се свържете,
          ще продължите оттам, докъдето сте стигнали.
        </p>
      </div>
    </div>
  );
}
