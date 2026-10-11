export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/logo-selia.png"
        alt=""
        aria-hidden="true"
        className="size-10 shrink-0 object-contain"
      />
      <span className="text-lg font-extrabold tracking-tight">
        SELIA
      </span>
    </div>
  );
}
