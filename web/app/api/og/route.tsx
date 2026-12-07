import { ImageResponse } from "next/og";
import { APP_NAME } from "@called/core";

export const runtime = "edge";

/**
 * "I called it" card, 1200×630, in the Trading Floor style (newsprint paper, ink, serif, mono numbers).
 * Rendered purely from query params: q, side, m (multiple), p (payout, optional).
 */
const C = { paper: "#F4F1E9", card: "#FBFAF6", ink: "#121212", ink2: "#3B3934", mute: "#6F6A5F", rule: "#D8D2C3", signal: "#FF4D00", yes: "#0B7A4B", yesSoft: "#DCEFE4", no: "#2340C8", noSoft: "#DFE4FA" };

/** Google Fonts TTF subset (cached per isolate); null if offline so we fall back to the default font. */
const cache = new Map<string, Promise<ArrayBuffer | null>>();
function gfont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "×—’“”…·¢";
        const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}&text=${encodeURIComponent(chars)}`)).text();
        const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
        if (!src) return null;
        return await (await fetch(src)).arrayBuffer();
      } catch {
        return null;
      }
    })();
    cache.set(key, p);
  }
  return p;
}

export async function GET(req: Request) {
  const [serif, mono, sans] = await Promise.all([gfont("Instrument Serif", 400), gfont("Geist Mono", 500), gfont("Geist", 600)]);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "Called it.").slice(0, 200);
  const side = url.searchParams.get("side") === "NO" ? "NO" : "YES";
  const mRaw = Number(url.searchParams.get("m"));
  const m = Number.isFinite(mRaw) && mRaw > 0 && mRaw < 10_000 ? mRaw.toFixed(2) : "—";
  const payout = (url.searchParams.get("p") || "").slice(0, 20);
  const qSize = q.length > 110 ? 56 : q.length > 70 ? 68 : 80;
  const sideColor = side === "YES" ? C.yes : C.no;
  const F = { serif: serif ? "Instrument Serif" : "serif", mono: mono ? "Geist Mono" : "monospace", sans: sans ? "Geist" : "sans-serif" };

  const fonts: { name: string; data: ArrayBuffer; weight: 400 | 500 | 600; style: "normal" }[] = [];
  if (serif) fonts.push({ name: "Instrument Serif", data: serif, weight: 400, style: "normal" });
  if (mono) fonts.push({ name: "Geist Mono", data: mono, weight: 500, style: "normal" });
  if (sans) fonts.push({ name: "Geist", data: sans, weight: 600, style: "normal" });

  const caps = { fontFamily: F.sans, fontSize: 18, letterSpacing: 3, textTransform: "uppercase" as const, color: C.mute, fontWeight: 600 };

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.paper, color: C.ink, padding: "40px 56px 0", position: "relative", fontFamily: F.sans }}>
        {/* masthead */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderBottom: `3px solid ${C.ink}`, paddingBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", fontFamily: F.serif, fontSize: 56, lineHeight: 1, letterSpacing: -1.5 }}>
            {APP_NAME}<span style={{ color: C.signal }}>.</span>
          </div>
          <div style={{ ...caps, display: "flex" }}>Verified win · Settled</div>
        </div>
        <div style={{ display: "flex", height: 1, background: C.ink, marginTop: 4 }} />

        <div style={{ display: "flex", flex: 1 }}>
          {/* question */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingTop: 36, paddingRight: 40 }}>
            <div style={{ ...caps, display: "flex", color: sideColor }}>{`Called ${side}`}</div>
            <div style={{ display: "flex", marginTop: 14, fontFamily: F.serif, fontSize: qSize, lineHeight: 0.98, letterSpacing: -2 }}>{q}</div>
          </div>

          {/* stamp */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 300, paddingTop: 20 }}>
            <div
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                border: `6px solid ${C.signal}`, color: C.signal, padding: "14px 26px", transform: "rotate(-8deg)",
              }}
            >
              <div style={{ display: "flex", fontFamily: F.serif, fontSize: 84, lineHeight: 0.9, letterSpacing: -2 }}>Called</div>
              <div style={{ display: "flex", fontFamily: F.serif, fontSize: 84, lineHeight: 0.9, letterSpacing: -2 }}>it.</div>
            </div>
          </div>
        </div>

        {/* stats ledger */}
        <div style={{ display: "flex", borderTop: `2px solid ${C.ink}`, marginBottom: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", padding: "16px 28px 0 0", borderRight: `1px solid ${C.rule}` }}>
            <div style={{ ...caps, display: "flex" }}>Side</div>
            <div style={{ display: "flex", marginTop: 10, fontFamily: F.mono, fontSize: 44, fontWeight: 500, color: "#fff", background: sideColor, padding: "2px 18px", borderRadius: 4 }}>{side}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", padding: "16px 28px 0", borderRight: payout ? `1px solid ${C.rule}` : "none" }}>
            <div style={{ ...caps, display: "flex" }}>Multiple</div>
            <div style={{ display: "flex", marginTop: 6, fontFamily: F.mono, fontSize: 64, fontWeight: 500, letterSpacing: -2, lineHeight: 1 }}>{m}×</div>
          </div>
          {payout && (
            <div style={{ display: "flex", flexDirection: "column", padding: "16px 28px 0" }}>
              <div style={{ ...caps, display: "flex" }}>Paid out</div>
              <div style={{ display: "flex", marginTop: 6, fontFamily: F.mono, fontSize: 64, fontWeight: 500, letterSpacing: -2, lineHeight: 1, color: C.yes }}>{payout}</div>
            </div>
          )}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 10, background: C.signal, display: "flex" }} />
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
      fonts: fonts.length ? fonts : undefined,
    },
  );
}
