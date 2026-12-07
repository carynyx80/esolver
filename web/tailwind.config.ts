import type { Config } from "tailwindcss";
/**
 * "Trading Floor" design system — see docs/DESIGN.md.
 * Legacy tokens (night/surface/line/lime) are kept ONLY so old code compiles during migration; do not use them.
 */
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: "#F4F1E9", 2: "#EBE7DC", 3: "#E1DCCD" },
        card: "#FBFAF6",
        ink: { DEFAULT: "#121212", 2: "#3B3934" },
        mute: "#6F6A5F",
        rule: { DEFAULT: "#D8D2C3", strong: "#121212" },
        signal: { DEFAULT: "#FF4D00", soft: "#FFE3D6", ink: "#B83700" },
        yes: { DEFAULT: "#0B7A4B", soft: "#DCEFE4", ink: "#075C38" },
        no: { DEFAULT: "#2340C8", soft: "#DFE4FA", ink: "#18308F" },
        // legacy (migration only)
        night: "#0A0A0A", surface: "#111111", line: "#1F1F1F", lime: "#D4FF3A",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        display: ["var(--font-serif)", "Georgia", "serif"],
      },
      borderRadius: { none: "0", sm: "2px", DEFAULT: "4px", md: "6px", lg: "8px" },
      boxShadow: {
        hard: "3px 3px 0 0 #121212",
        "hard-sm": "2px 2px 0 0 #121212",
        lift: "0 1px 0 #D8D2C3, 0 8px 24px -12px rgba(18,18,18,.18)",
      },
      letterSpacing: { tightest: "-0.04em", display: "-0.03em", caps: "0.14em" },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        pulseDot: { "0%,100%": { opacity: "1" }, "50%": { opacity: ".25" } },
        flashUp: { "0%": { backgroundColor: "#DCEFE4" }, "100%": { backgroundColor: "transparent" } },
        flashDown: { "0%": { backgroundColor: "#DFE4FA" }, "100%": { backgroundColor: "transparent" } },
      },
      animation: {
        marquee: "marquee 60s linear infinite",
        pulseDot: "pulseDot 1.4s ease-in-out infinite",
        flashUp: "flashUp 900ms ease-out",
        flashDown: "flashDown 900ms ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
