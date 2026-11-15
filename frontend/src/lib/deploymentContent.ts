/**
 * Per-deployment content that comes from optional build-time env vars
 * (see `.env.example`): the organiser's contact details and the registration
 * help videos. Unset or blank values yield empty lists, and the UI then hides
 * the block.
 */

export type ContactLink = { kind: "phone" | "email"; label: string; href: string };

export type HelpVideo = { title: string; url: string };

function splitList(raw: string | undefined, separator: string): string[] {
  return (raw ?? "")
    .split(separator)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * `VITE_CONTACT_PHONE` and `VITE_CONTACT_EMAIL` → links, phones first. Each may
 * hold several values separated by commas; a phone keeps its written form as
 * the label and dials its digits (and a leading +).
 */
export function contactLinks(input: {
  phone?: string;
  email?: string;
}): ContactLink[] {
  const phones = splitList(input.phone, ",").flatMap((label): ContactLink[] => {
    const dial = label.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
    return /\d/.test(dial) ? [{ kind: "phone", label, href: `tel:${dial}` }] : [];
  });
  const emails = splitList(input.email, ",")
    .filter((email) => /^[^\s@]+@[^\s@]+$/.test(email))
    .map((email): ContactLink => ({ kind: "email", label: email, href: `mailto:${email}` }));
  return [...phones, ...emails];
}

/**
 * `VITE_HELP_VIDEOS` → videos: entries separated by `;`, each
 * `Title|https://…`. Entries without a title or an http(s) URL are skipped.
 */
export function parseHelpVideos(raw: string | undefined): HelpVideo[] {
  return splitList(raw, ";").flatMap((entry): HelpVideo[] => {
    const bar = entry.lastIndexOf("|");
    if (bar < 0) return [];
    const title = entry.slice(0, bar).trim();
    const url = entry.slice(bar + 1).trim();
    return title && /^https?:\/\/\S+$/.test(url) ? [{ title, url }] : [];
  });
}
