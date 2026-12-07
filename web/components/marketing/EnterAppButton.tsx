"use client";
import { useEnterApp } from "@/components/cinematic/EnterAppProvider";
import { Magnetic } from "./Magnetic";

const sizes = {
  sm: "h-10 px-5 text-sm",
  md: "h-12 px-7 text-[15px]",
  lg: "h-14 px-9 text-base sm:h-16 sm:px-10 sm:text-lg",
};

export function EnterAppButton({
  children = "Enter App",
  size = "md",
  className = "",
  magnetic = true,
  variant = "lime",
}: {
  children?: React.ReactNode;
  size?: keyof typeof sizes;
  className?: string;
  magnetic?: boolean;
  variant?: "lime" | "bare";
}) {
  const { enter } = useEnterApp();
  const btn =
    variant === "bare" ? (
      <button type="button" onClick={enter} className={className}>
        {children}
      </button>
    ) : (
      <button
        type="button"
        onClick={enter}
        className={`group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-lime font-semibold text-ink shadow-[0_0_0_0_rgba(212,255,58,0)] transition-[box-shadow,transform] duration-300 hover:shadow-[0_0_40px_4px_rgba(212,255,58,.35)] active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime ${sizes[size]} ${className}`}
      >
        <span className="relative z-10">{children}</span>
        <svg aria-hidden className="relative z-10 h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" viewBox="0 0 16 16" fill="none">
          <path d="M3 8h10m0 0L9 4m4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    );
  return magnetic ? <Magnetic>{btn}</Magnetic> : btn;
}
