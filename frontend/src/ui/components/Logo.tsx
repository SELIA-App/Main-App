const NAME = "SELIA";

/** The brand mark and name; `compact` keeps only the mark (the name becomes its alt text). */
export function Logo({ compact = false }: { compact?: boolean } = {}) {
  if (compact) {
    return (
      <img
        src="/logo-selia.png"
        alt={NAME}
        title={NAME}
        className="size-10 shrink-0 object-contain"
      />
    );
  }
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/logo-selia.png"
        alt=""
        aria-hidden="true"
        className="size-10 shrink-0 object-contain"
      />
      <span className="text-lg font-extrabold tracking-tight">{NAME}</span>
    </div>
  );
}
