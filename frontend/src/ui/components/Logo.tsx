const dots = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-gold)",
  "var(--brand-green)",
  "var(--brand-purple)",
];

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex -space-x-1.5">
        {dots.map((c, i) => (
          <span
            key={i}
            className="h-4 w-4 rounded-full ring-2 ring-white"
            style={{ background: c }}
          />
        ))}
      </div>
      <span className="text-lg font-extrabold tracking-tight">
        SELIA{" "}
        {/* The qualifier is the first thing to go on a phone: the wordmark
            plus the dots already identify the app, and holding on to
            "· Регистрации" costs ~95px that the header's nav trigger and
            theme toggle need at 390px. */}
        <span className="hidden font-semibold text-muted-foreground sm:inline">
          · Регистрации
        </span>
      </span>
    </div>
  );
}
