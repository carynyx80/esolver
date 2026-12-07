export function PaperBadge({ label = "Paper demo" }: { label?: string }) {
  return (
    <span className="num inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/30 px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-mute">
      {label}
    </span>
  );
}
