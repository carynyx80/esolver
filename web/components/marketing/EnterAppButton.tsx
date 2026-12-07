"use client";
import { useEnterApp } from "@/components/cinematic/EnterAppProvider";

const sizes = {
  sm: "h-9 px-3.5 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[15px] sm:h-14 sm:px-7 sm:text-base",
};

const variants = {
  /** primary: signal + hard shadow */
  signal: "bg-signal text-white shadow-hard hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  ink: "bg-ink text-paper shadow-hard hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  outline: "border border-ink bg-transparent text-ink hover:bg-ink hover:text-paper",
};

/** Opens the Enter App cinematic. `variant="bare"` renders an unstyled button (className only). */
export function EnterAppButton({
  children = "Enter App",
  size = "md",
  variant = "signal",
  arrow = true,
  className = "",
}: {
  children?: React.ReactNode;
  size?: keyof typeof sizes;
  variant?: keyof typeof variants | "bare";
  arrow?: boolean;
  className?: string;
}) {
  const { enter } = useEnterApp();
  if (variant === "bare")
    return (
      <button type="button" onClick={enter} className={className}>
        {children}
      </button>
    );
  return (
    <button
      type="button"
      onClick={enter}
      className={`group inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-semibold tracking-[-0.01em] transition-[transform,box-shadow,background-color,color] duration-150 ease-out ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
      {arrow && (
        <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" fill="none">
          <path d="M2.5 8h11m0 0L9 3.5M13.5 8 9 12.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
        </svg>
      )}
    </button>
  );
}
