import { cn } from "@/lib/utils";

const NAME = "SELIA";

/**
 * The SELIA mark: an admission ticket (notched on both sides) with a tick cut
 * out of it — "registered". One path, drawn in `currentColor`, so it follows
 * the surrounding text colour in both themes. The same shape is in
 * `public/favicon.svg` and the dashboard watermark in `dashboard.css`.
 */
export const LOGO_MARK_PATH =
  "M7 7H25A4 4 0 0 1 29 11V13A3 3 0 0 0 29 19V21A4 4 0 0 1 25 25H7A4 4 0 0 1 3 21V19A3 3 0 0 0 3 13V11A4 4 0 0 1 7 7Z" +
  "M9 17L14 22L23 13L21 11L14 18L11 15Z";

/** The mark on its own. Decorative unless a `title` is given. */
export function LogoMark({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("shrink-0", className)}
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path d={LOGO_MARK_PATH} fillRule="evenodd" />
    </svg>
  );
}

/** The brand mark and name; `compact` keeps only the mark (the name becomes its accessible name). */
export function Logo({ compact = false }: { compact?: boolean } = {}) {
  if (compact) {
    return <LogoMark title={NAME} className="size-10 text-primary" />;
  }
  return (
    <div className="flex items-center gap-2">
      <LogoMark className="size-10 text-primary" />
      <span className="text-xl font-black tracking-tight">{NAME}</span>
    </div>
  );
}
