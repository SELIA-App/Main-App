import { useLayoutEffect, useState } from "react";

/** The least height of a table fitted to the window; below it the page scrolls. */
export const TABLE_MIN_HEIGHT = 565;

/**
 * The space the page keeps under `el`: what follows it and the bottom
 * padding, border and margin of every box around it, up to `body`.
 */
function spaceBelow(el: HTMLElement): number {
  let below = 0;
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    below += parseFloat(getComputedStyle(node).marginBottom) || 0;
    for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
      const style = getComputedStyle(sib);
      if (style.display === "none" || style.position === "absolute" || style.position === "fixed") {
        continue;
      }
      below +=
        sib.getBoundingClientRect().height +
        (parseFloat(style.marginTop) || 0) +
        (parseFloat(style.marginBottom) || 0);
    }
    const parent: HTMLElement | null = node.parentElement;
    if (parent) {
      const style = getComputedStyle(parent);
      below +=
        (parseFloat(style.paddingBottom) || 0) +
        (parseFloat(style.borderBottomWidth) || 0);
    }
    node = parent;
  }
  return below;
}

/**
 * The height that takes an element from where it starts on the page to the
 * bottom of the window, less whatever the page keeps under it, and at least
 * `minHeight`. Given to a table that scrolls on its own, the page does not
 * scroll as well — unless the window is too short for `minHeight`. Follows
 * the window and whatever above it grows or shrinks.
 */
export function useFitToViewport<T extends HTMLElement>(minHeight: number) {
  // A callback ref, so measuring starts whenever the element mounts — also
  // when the page first shows a placeholder and the element only later.
  const [el, ref] = useState<T | null>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const fit = Math.floor(window.innerHeight - top - spaceBelow(el));
      setHeight(Math.max(minHeight, fit));
    };
    measure();
    // What sits above (the filters wrapping, chips showing) moves the start.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    if (el.parentElement) observer.observe(el.parentElement);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [el, minHeight]);

  return { ref, height };
}
