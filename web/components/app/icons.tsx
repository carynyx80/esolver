import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({ width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "square" as const, strokeLinejoin: "miter" as const, "aria-hidden": true, ...p });

/** Thin, square-capped line icons to match the ruled, newsprint look. */
export const I = {
  markets: (p: P) => <svg {...base(p)}><path d="M3 4h18M3 10h18M3 16h18M3 21h12" /></svg>,
  swipe: (p: P) => <svg {...base(p)}><rect x="6" y="3" width="12" height="18" /><path d="M6 8h12" strokeDasharray="1.5 2" /><path d="M2 9v6M22 9v6" /></svg>,
  bets: (p: P) => <svg {...base(p)}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>,
  parlay: (p: P) => <svg {...base(p)}><path d="M4 6h6l4 6-4 6H4M14 12h6" /></svg>,
  trophy: (p: P) => <svg {...base(p)}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></svg>,
  jackpot: (p: P) => <svg {...base(p)}><rect x="3" y="8" width="3.6" height="8" /><rect x="7.6" y="8" width="3.6" height="8" /><rect x="12.2" y="8" width="3.6" height="8" /><rect x="16.8" y="8" width="3.6" height="8" /></svg>,
  wallet: (p: P) => <svg {...base(p)}><rect x="3" y="6" width="18" height="14" /><path d="M3 10h18M16 15h2" /></svg>,
  token: (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v10M9 9.5h4.5a1.5 1.5 0 0 1 0 3H10a1.5 1.5 0 0 0 0 3h5" /></svg>,
  docs: (p: P) => <svg {...base(p)}><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></svg>,
  settings: (p: P) => <svg {...base(p)}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><rect x="14" y="5" width="4" height="4" /><rect x="8" y="15" width="4" height="4" /></svg>,
  shield: (p: P) => <svg {...base(p)}><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Z" /></svg>,
  search: (p: P) => <svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>,
  bell: (p: P) => <svg {...base(p)}><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 8-2.5 8h17S18 15 18 9" /><path d="M10 20.5h4" /></svg>,
  more: (p: P) => <svg {...base(p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>,
  close: (p: P) => <svg {...base(p)}><path d="M18 6 6 18M6 6l12 12" /></svg>,
  grid: (p: P) => <svg {...base(p)}><rect x="4" y="4" width="6.5" height="6.5" /><rect x="13.5" y="4" width="6.5" height="6.5" /><rect x="4" y="13.5" width="6.5" height="6.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" /></svg>,
  list: (p: P) => <svg {...base(p)}><path d="M3 6h18M3 12h18M3 18h18" /></svg>,
  plus: (p: P) => <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>,
  copy: (p: P) => <svg {...base(p)}><rect x="9" y="9" width="12" height="12" /><path d="M5 15H3V3h12v2" /></svg>,
  check: (p: P) => <svg {...base(p)}><path d="M20 6 9 17l-5-5" /></svg>,
  external: (p: P) => <svg {...base(p)}><path d="M14 4h6v6M10 14 20 4M18 14v6H4V6h6" /></svg>,
  eyeOff: (p: P) => <svg {...base(p)}><path d="M17.9 17.9A10 10 0 0 1 12 20c-7 0-10-8-10-8a18 18 0 0 1 5-6M9.9 4.2A9 9 0 0 1 12 4c7 0 10 8 10 8a18 18 0 0 1-2.2 3.2M2 2l20 20" /><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2" /></svg>,
  x: (p: P) => <svg {...base(p)} stroke="none" fill="currentColor"><path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.3 4.7H5.5l11.2 14.5Z" /></svg>,
  back: (p: P) => <svg {...base(p)}><path d="M15 18l-6-6 6-6" /></svg>,
  fwd: (p: P) => <svg {...base(p)}><path d="M9 18l6-6-6-6" /></svg>,
  up: (p: P) => <svg {...base(p)}><path d="M6 15l6-6 6 6" /></svg>,
  down: (p: P) => <svg {...base(p)}><path d="M6 9l6 6 6-6" /></svg>,
  flame: (p: P) => <svg {...base(p)}><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-2-6-1 4-5 7-5 12 0 4 3 7 8 7Z" /></svg>,
  slip: (p: P) => <svg {...base(p)}><path d="M5 3h14v18H5z" /><path d="M8 8h8M8 12h8M8 16h4" /></svg>,
};
