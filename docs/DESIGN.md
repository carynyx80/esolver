# Resolved Markets design system: "Trading Floor"

This replaces the old Framer-style look (black, lime glow, 3D cards, grain, magnetic buttons, Lenis). Remove those patterns.

**Idea:** a financial broadsheet crossed with a live sportsbook. Warm newsprint paper, black ink, hairline rules, a serif masthead and dense, honest data tables. It should feel trustworthy and fast, like a trading desk, not a crypto landing page.

## Tokens (tailwind.config.ts)
| Role | Token | Hex |
|---|---|---|
| Page background | `bg-paper` | #F4F1E9 |
| Sunken / alt rows | `bg-paper-2`, `bg-paper-3` | #EBE7DC / #E1DCCD |
| Cards, inputs | `bg-card` | #FBFAF6 |
| Text | `text-ink`, `text-ink-2`, `text-mute` | #121212 / #3B3934 / #6F6A5F |
| Rules | `border-rule` (hairline), `border-rule-strong` (ink) | #D8D2C3 / #121212 |
| Signal accent: primary CTAs, LIVE, active nav, key numbers. Use sparingly | `signal` (+ `signal-soft`, `signal-ink`) | #FF4D00 |
| YES | `yes`, `yes-soft`, `yes-ink` | #0B7A4B |
| NO | `no`, `no-soft`, `no-ink` | #2340C8 |

YES is green and NO is cobalt. Never use red for NO. Wins are shown in `yes`. Don't introduce other colours.

## Type
- **Serif display** (`font-serif`, Instrument Serif 400, italic allowed) for mastheads, page titles, section heads and big numbers in heroes. Large, `tracking-display`, tight leading (0.9–1.0).
- **Sans** (`font-sans`, Geist) for UI and body: 14–16px, ink-2 for body copy.
- **Mono** (`.num`, Geist Mono) for every price, %, $ amount, odds, countdown and address.
- **Labels:** `.caps` (11px, 0.14em tracking, uppercase, semibold, mute).

## Shape and surface
- Mostly square: radius `rounded-sm`/`rounded` (2–4px). Pills only for status chips.
- Structure comes from **1px rules** (`border-rule`), not shadows. Sections are separated by full-width ink rules (`border-rule-strong`), like a newspaper.
- Primary button: `bg-ink text-paper` or `bg-signal text-white` with `shadow-hard`, which on hover/active shifts by translate(1px,1px) and uses `shadow-hard-sm`. Secondary: `border border-ink bg-transparent`.
- YES/NO buttons: solid `bg-yes`/`bg-no` white text when selected; `bg-yes-soft text-yes-ink` / `bg-no-soft text-no-ink` otherwise. Show the price in mono on the button (e.g. "YES 51¢").
- No glows, gradients, blur, grain, 3D or cursor effects. `.hatch` and `.dotgrid` are allowed as subtle texture fills.

## Data display
- Prefer tables and lists with aligned mono columns over card grids. Alternate rows can use `bg-paper-2`.
- Probability bars: a 4–6px track in `paper-3` with the YES share in `yes`.
- Price changes flash `animate-flashUp` / `animate-flashDown` on the cell. Show ▲/▼ deltas in mono.
- LIVE indicator: a small signal-coloured dot with `animate-pulseDot` plus a `.caps` "LIVE" label.
- Countdowns are mono: `2h 14m`, or `04:12` under an hour, in `signal` under 30 minutes.

## Motion
Restrained and functional: 120–200ms ease-out on hover/press; the ticker tape may scroll; number flashes on change; page content fades up 8px once. Honour `prefers-reduced-motion`.

## Voice
Short, confident, newsroom-like: "Call it.", "Top of the board", "Closing soon", "Settled by Hyperliquid".
