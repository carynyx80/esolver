import { Reveal } from "./Reveal";

export function SectionHeading({
  index,
  eyebrow,
  title,
  sub,
  className = "",
}: {
  index: string;
  eyebrow: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between ${className}`}>
      <div>
        <Reveal>
          <p className="num mb-5 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-mute">
            <span className="text-white">{index}</span>
            <span className="h-px w-8 bg-line" />
            {eyebrow}
          </p>
        </Reveal>
        <Reveal delay={0.05}>
          <h2 className="font-display text-[clamp(44px,8vw,120px)] font-black uppercase leading-[0.86] tracking-display">{title}</h2>
        </Reveal>
      </div>
      {sub && (
        <Reveal delay={0.1} className="max-w-sm text-base leading-relaxed text-mute lg:pb-3">
          {sub}
        </Reveal>
      )}
    </div>
  );
}
