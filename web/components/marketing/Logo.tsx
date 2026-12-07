export function Logo({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-[19px] font-black tracking-display ${className}`}>
      <span aria-hidden className="relative inline-flex h-5 w-5 items-center justify-center rounded-full bg-lime">
        <span className="h-1.5 w-1.5 rounded-full bg-ink" />
      </span>
      {name}
    </span>
  );
}
