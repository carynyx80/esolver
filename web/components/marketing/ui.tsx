/** Server-safe layout primitives for the "Trading Floor" marketing pages. */

export const WRAP = "mx-auto w-full max-w-[1320px] px-4 sm:px-8";

export function LiveDot({ label = "Live", className = "" }: { label?: string | null; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span aria-hidden className="h-[7px] w-[7px] animate-pulseDot rounded-full bg-signal" />
      {label && <span className="caps text-ink">{label}</span>}
    </span>
  );
}

export function PaperBadge({ title = "Paper demo value, not live data" }: { title?: string }) {
  return (
    <span title={title} className="caps inline-flex items-center rounded-full border border-dashed border-mute px-2 py-[1px] !text-[10px] text-mute">
      Paper
    </span>
  );
}

/** Newspaper section head: ink rule, folio + kicker, serif headline, optional deck on the right. */
export function SectionHead({
  folio,
  kicker,
  title,
  deck,
  aside,
  id,
  compact,
}: {
  folio: string;
  kicker: string;
  title: React.ReactNode;
  deck?: React.ReactNode;
  aside?: React.ReactNode;
  id?: string;
  /** half-width variant for side-by-side spreads */
  compact?: boolean;
}) {
  if (compact)
    return (
      <header className="border-t border-rule-strong pt-3">
        <div className="flex items-center justify-between gap-4">
          <p className="caps text-mute">
            <span className="num text-ink">§{folio}</span>
            <span className="mx-2 text-rule">/</span>
            {kicker}
          </p>
          {aside}
        </div>
        <h2 id={id} className="mt-6 font-serif text-[44px] leading-[0.95] tracking-display sm:text-[56px]">
          {title}
        </h2>
        {deck && <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-2">{deck}</p>}
      </header>
    );
  return (
    <header className="border-t border-rule-strong pt-3">
      <div className="flex items-center justify-between gap-4">
        <p className="caps text-mute">
          <span className="num text-ink">§{folio}</span>
          <span className="mx-2 text-rule">/</span>
          {kicker}
        </p>
        {aside}
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-8">
        <h2 id={id} className="font-serif text-[44px] leading-[0.95] tracking-display sm:text-[64px] lg:col-span-7 lg:text-[76px]">
          {title}
        </h2>
        {deck && <p className="max-w-md text-[15px] leading-relaxed text-ink-2 lg:col-span-4 lg:col-start-9 lg:pb-2">{deck}</p>}
      </div>
    </header>
  );
}

export function ArrowRight({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none">
      <path d="M2.5 8h11m0 0L9 3.5M13.5 8 9 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

export function XIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
