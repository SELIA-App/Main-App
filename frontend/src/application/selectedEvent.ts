import { useEffect, useSyncExternalStore } from "react";
import { useParams } from "@tanstack/react-router";
import {
  resolveSelectedSlug,
  SELECTED_EVENT_KEY,
} from "@/ui/lib/selectedEvent";
import { useAdminEvents } from "./events";

/**
 * The Selected event (see GLOSSARY): one choice shared by every event-bound
 * module, remembered in the browser. Storage can be missing or throw (private
 * windows, blocked site data), so the choice also lives in memory.
 */
let current: string | null | undefined;
const listeners = new Set<() => void>();

function readStored(): string | null {
  try {
    return window.localStorage.getItem(SELECTED_EVENT_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): string | null {
  if (current === undefined) current = readStored();
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SELECTED_EVENT_KEY) return;
    current = e.newValue;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function rememberEvent(slug: string | null): void {
  if (getSnapshot() === slug) return;
  current = slug;
  try {
    if (slug) window.localStorage.setItem(SELECTED_EVENT_KEY, slug);
    else window.localStorage.removeItem(SELECTED_EVENT_KEY);
  } catch {
    // Not persisted; the in-memory choice still holds for this tab.
  }
  listeners.forEach((listener) => listener());
}

/**
 * The Selected event among the events the caller may open
 * (`GET /admin/events`). `slug` is `undefined` while the list loads, when
 * nothing is remembered, or when the remembered event is no longer allowed.
 */
export function useSelectedEvent(enabled = true) {
  const events = useAdminEvents(enabled);
  const remembered = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const allowed = events.data ?? [];
  const slug = resolveSelectedSlug(remembered, allowed);
  return {
    slug,
    event: allowed.find((event) => event.slug === slug),
    events: allowed,
    isLoading: events.isLoading,
    select: rememberEvent,
  };
}

/**
 * Opening `/<module>/:eventSlug/…` directly (a bookmark, a shared link) makes
 * that event the Selected event, when the caller may open it.
 */
export function useRememberRouteEvent(enabled = true) {
  const { eventSlug } = useParams({ strict: false }) as { eventSlug?: string };
  const events = useAdminEvents(enabled);
  const allowed = resolveSelectedSlug(eventSlug ?? null, events.data ?? []);
  useEffect(() => {
    if (allowed) rememberEvent(allowed);
  }, [allowed]);
}
