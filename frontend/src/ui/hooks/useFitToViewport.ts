import { useLayoutEffect, useRef, useState } from "react";

/**
 * The height that takes an element from where it starts on the page to the
 * bottom of the window, less `bottomGap`, and at least `minHeight`. Given to a
 * table that scrolls on its own, the page under it then does not scroll as
 * well. Follows the window and whatever above it grows or shrinks.
 */
export function useFitToViewport<T extends HTMLElement>(
  bottomGap: number,
  minHeight = 320,
) {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(minHeight, window.innerHeight - top - bottomGap));
    };
    measure();
    // What sits above (the filters wrapping, chips showing) moves the start.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [bottomGap, minHeight]);

  return { ref, height };
}
