import type { CaptureResult } from "posthog-js";

/*
 * Session replay must not show participants: their names, contacts, IDs,
 * parents, schools, groups, accommodation or invoices. Everything else
 * (categories, criteria, scores, the app's own labels) may stay readable so
 * the team can follow what a user did. Text is decided per node, first rule
 * that applies:
 *
 * 1. The nearest `data-ph-mask` / `data-ph-unmask` marker.
 * 2. Pages with no participant data: everything readable.
 * 3. Portal pages: readable, except the searchable pickers. They show one
 *    person's own data, and every value of it is marked `data-ph-mask`.
 * 4. Places that hold participant data: masked (see `MASKED_TEXT`).
 * 5. Interface chrome: readable (see `CHROME`, narrower in accommodation).
 * 6. Anything else: masked.
 */

/** Pages that show no participant data, so nothing on them is masked. */
const READABLE_PAGES = [
  /^\/$/,
  /^\/events\/?$/,
  // Not export: it previews participant rows.
  /^\/events\/[^/]+\/(statistics|categories|transport|settings)\/?$/,
  /^\/scoring\/[^/]+\/(setup|jury)\/?$/,
  /^\/system\/(schools|event-types|hotels)\/?$/,
  // Sign-in errors (e.g. the device clock check) and the social-link return.
  /^\/callback\/?$/,
  /^\/account\/link-callback\/?$/,
];

/**
 * The participant portal: a person's own dashboard, registration form and
 * details, and profile. Its texts stay readable; the person's data is marked.
 */
const PORTAL_PAGES = [/^\/me(\/|$)/, /^\/register(\/|$)/, /^\/account(\/|$)/];

/** The chosen city or school in the registration form. */
const SEARCHABLE_PICKER = "button[role=combobox]:not([data-slot=select-trigger])";

/**
 * Participant data inside chrome: table cells (`td`, OpsTable's `role=cell`)
 * hold the records, links and buttons in them included; `tel:`/`mailto:`
 * links; searchable pickers (the chosen person or school; a plain Select with
 * fixed options stays readable); labels in dialogs and sheets, which name
 * participants (e.g. split group).
 */
const MASKED_TEXT = [
  "td",
  "[role=cell]",
  "a[href^='tel:']",
  "a[href^='mailto:']",
  SEARCHABLE_PICKER,
  "[role=dialog] label",
].join(",");

/** Interface chrome that renders the app's own labels. */
const CHROME = [
  "nav",
  "button",
  "a",
  "label",
  "legend",
  "th",
  "h1",
  "h2",
  "h3",
  "h4",
  "[role=tab]",
  "[role=menuitem]",
  "[role=columnheader]",
  "[data-slot=card-title]",
  "[data-slot=dialog-title]",
  "[data-slot=alert-dialog-title]",
  "[data-slot=sidebar-group-label]",
].join(",");

/**
 * Accommodation lists participants and groups as buttons and headings, so
 * there only the navigation and the table headers stay readable.
 */
const ACCOMMODATION_CHROME = [
  "nav",
  "th",
  "[role=tab]",
  "[role=menuitem]",
  "[role=columnheader]",
].join(",");

/** rrweb's own masking: one `*` per non-space character. */
const mask = (text: string) => text.replace(/\S/g, "*");

/** Replay text: readable where it can't identify a participant. */
export function maskReplayText(text: string, element?: HTMLElement | null) {
  if (!element) return mask(text);
  const marked = element.closest("[data-ph-mask],[data-ph-unmask]");
  if (marked) return marked.hasAttribute("data-ph-mask") ? mask(text) : text;

  const path = window.location.pathname;
  if (READABLE_PAGES.some((page) => page.test(path))) return text;
  if (PORTAL_PAGES.some((page) => page.test(path))) {
    return element.closest(SEARCHABLE_PICKER) ? mask(text) : text;
  }
  if (element.closest(MASKED_TEXT)) return mask(text);
  const chrome = path.startsWith("/accommodation") ? ACCOMMODATION_CHROME : CHROME;
  return element.closest(chrome) ? text : mask(text);
}

/** Attributes that carry text, often a name (`aria-label="…: Иван Петров"`). */
const TEXT_ATTRIBUTES = new Set([
  "title",
  "alt",
  "aria-label",
  "aria-description",
  "aria-valuetext",
]);

/** Replay attributes: text-bearing ones and `tel:`/`mailto:` targets masked. */
export function maskReplayAttribute(name: string, value: string) {
  if (TEXT_ATTRIBUTES.has(name)) return mask(value);
  if (name === "href" && /^(tel|mailto):/i.test(value)) {
    return value.replace(/:.*/, ":***");
  }
  return value;
}

/** URL query params that carry free text (the participants list's `?search=`). */
const FREE_TEXT_PARAM = /([?&]search=)[^&#]*/g;

/** Masks free-text search params in every URL-valued event property. */
export function maskUrlSearch(event: CaptureResult | null): CaptureResult | null {
  if (!event?.properties) return event;
  for (const [key, value] of Object.entries(event.properties)) {
    if (typeof value === "string" && /^https?:\/\//.test(value)) {
      event.properties[key] = value.replace(FREE_TEXT_PARAM, "$1***");
    }
  }
  return event;
}
