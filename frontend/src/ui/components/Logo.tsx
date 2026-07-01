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
        <span className="font-semibold text-muted-foreground">
          · Регистрации
        </span>
      </span>
    </div>
  );
}
