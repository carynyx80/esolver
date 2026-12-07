import { ImageResponse } from "next/og";
import { APP_NAME, ELYSIUM } from "@called/core";

export const alt = `${APP_NAME}: Call it. Get paid.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPER = "#F4F1E9";
const INK = "#121212";
const MUTE = "#6F6A5F";
const RULE = "#D8D2C3";
const SIGNAL = "#FF4D00";

/** Instrument Serif from Google Fonts (TTF). Falls back to the default font if the network is unavailable at build. */
async function serif(style: "normal" | "italic"): Promise<ArrayBuffer | null> {
  try {
    const family = style === "italic" ? "Instrument+Serif:ital@1" : "Instrument+Serif";
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}`, { headers: { "User-Agent": "Mozilla/4.0" } })).text();
    const url = css.match(/src:\s*url\(([^)]+)\)\s*format\('(?:truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    return await (await fetch(url)).arrayBuffer();
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const [regular, italic] = await Promise.all([serif("normal"), serif("italic")]);
  const fonts = [
    ...(regular ? [{ name: "Serif", data: regular, style: "normal" as const, weight: 400 as const }] : []),
    ...(italic ? [{ name: "Serif", data: italic, style: "italic" as const, weight: 400 as const }] : []),
  ];
  const ff = fonts.length ? "Serif" : "serif";
  const rows: [string, number][] = [
    ["BTC above $100k on Dec 31?", 41],
    ["Fed cuts rates in December?", 63],
    ["ETH flips $5,000 this quarter?", 22],
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: PAPER, color: INK, padding: "40px 64px", fontFamily: "sans-serif" }}>
        {/* dateline */}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 18, letterSpacing: 3, textTransform: "uppercase", color: MUTE, borderBottom: `1px solid ${RULE}`, paddingBottom: 12 }}>
          <span>{ELYSIUM.name} edition · chain {ELYSIUM.chainId}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 10, color: INK }}>
            <span style={{ width: 10, height: 10, borderRadius: 999, background: SIGNAL }} />
            Live
          </span>
        </div>
        {/* nameplate */}
        <div style={{ display: "flex", justifyContent: "center", fontFamily: ff, fontSize: 84, lineHeight: 1, paddingTop: 18, paddingBottom: 14 }}>{APP_NAME}</div>
        <div style={{ display: "flex", height: 4, background: INK }} />
        <div style={{ display: "flex", height: 1, background: INK, marginTop: 3 }} />

        <div style={{ display: "flex", flex: 1, paddingTop: 30 }}>
          <div style={{ display: "flex", flexDirection: "column", width: 640, paddingRight: 40, borderRight: `1px solid ${INK}` }}>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: ff, fontSize: 132, lineHeight: 0.9, letterSpacing: -4 }}>
              <span>Call it.</span>
              <span style={{ fontStyle: "italic" }}>Get paid.</span>
            </div>
            <div style={{ display: "flex", fontSize: 24, color: "#3B3934", marginTop: 26 }}>Instant fills · Parlays · Cash out anytime</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingLeft: 36 }}>
            <div style={{ display: "flex", fontFamily: ff, fontSize: 34, borderBottom: `1px solid ${INK}`, paddingBottom: 8 }}>Top of the board</div>
            {rows.map(([q, p]) => (
              <div key={q} style={{ display: "flex", flexDirection: "column", borderBottom: `1px solid ${RULE}`, padding: "12px 0" }}>
                <span style={{ fontSize: 19 }}>{q}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 8 }}>
                  <span style={{ fontSize: 18, fontWeight: 700, width: 48 }}>{p}%</span>
                  <div style={{ display: "flex", flex: 1, height: 6, background: "#E1DCCD" }}>
                    <div style={{ width: `${p}%`, height: 6, background: "#0B7A4B" }} />
                  </div>
                  <span style={{ fontSize: 15, background: "#DCEFE4", color: "#075C38", padding: "3px 8px", fontWeight: 700 }}>YES {p}¢</span>
                  <span style={{ fontSize: 15, background: "#DFE4FA", color: "#18308F", padding: "3px 8px", fontWeight: 700 }}>NO {100 - p}¢</span>
                </div>
              </div>
            ))}
            <span style={{ fontSize: 13, color: MUTE, marginTop: 8, letterSpacing: 2, textTransform: "uppercase" }}>Illustrative prices</span>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
