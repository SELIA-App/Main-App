import { useEffect, useState } from "react";

/** Tailwind's `lg` breakpoint. */
const DESKTOP_QUERY = "(min-width: 1024px)";

/** True from the `lg` breakpoint up; follows window resizes. */
export function useIsDesktop(): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches,
  );
  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return matches;
}
