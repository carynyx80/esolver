import { ImageResponse } from "next/og";
import { APP_NAME } from "@called/core";

export const runtime = "edge";

/** "I called it" card, 1200×630. Rendered purely from query params: q, side, m (multiple), p (payout, optional). */
/** Inter Tight 800 TTF from Google Fonts (cached per isolate); falls back to the default font if offline. */
let fontPromise: Promise<ArrayBuffer | null> | null = null;
function loadFont(): Promise<ArrayBuffer | null> {
  fontPromise ??= (async () => {
    try {
      // text= subset request returns a single TTF covering printable ASCII + a few symbols
      const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "×—’“”…";
      const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Inter+Tight:wght@800&text=${encodeURIComponent(chars)}`)).text();
      const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
      if (!src) return null;
      return await (await fetch(src)).arrayBuffer();
    } catch {
      return null;
    }
  })();
  return fontPromise;
}

export async function GET(req: Request) {
  const font = await loadFont();
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "Called it.").slice(0, 200);
  const side = url.searchParams.get("side") === "NO" ? "NO" : "YES";
  const mRaw = Number(url.searchParams.get("m"));
  const m = Number.isFinite(mRaw) && mRaw > 0 && mRaw < 10_000 ? mRaw.toFixed(2) : "—";
  const payout = (url.searchParams.get("p") || "").slice(0, 20);
  const qSize = q.length > 110 ? 48 : q.length > 70 ? 58 : 68;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#000", color: "#fff", padding: 64, position: "relative", fontFamily: font ? "Inter Tight" : "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 44, height: 44, background: "#D4FF3A", color: "#000", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: 900 }}>C</div>
          <div style={{ fontSize: 32, fontWeight: 900, letterSpacing: -1.5 }}>{APP_NAME}</div>
        </div>

        <div style={{ display: "flex", marginTop: 56, maxWidth: 780, fontSize: qSize, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2.5 }}>{q}</div>

        <div style={{ display: "flex", marginTop: "auto", alignItems: "flex-end", gap: 48 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: "#8A8A8A", textTransform: "uppercase", letterSpacing: 4 }}>Side</div>
            <div
              style={{
                display: "flex", marginTop: 8, fontSize: 56, fontWeight: 900, padding: "4px 28px", borderRadius: 16,
                background: side === "YES" ? "#D4FF3A" : "transparent", color: side === "YES" ? "#000" : "#fff", border: side === "YES" ? "4px solid #D4FF3A" : "4px solid #fff",
              }}
            >
              {side}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: "#8A8A8A", textTransform: "uppercase", letterSpacing: 4 }}>Payout</div>
            <div style={{ display: "flex", marginTop: 8, fontSize: 96, fontWeight: 800, letterSpacing: -4, color: "#D4FF3A", lineHeight: 1 }}>{m}×</div>
          </div>
          {payout && (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 22, color: "#8A8A8A", textTransform: "uppercase", letterSpacing: 4 }}>Won</div>
              <div style={{ display: "flex", marginTop: 8, fontSize: 56, fontWeight: 800, letterSpacing: -2 }}>{payout}</div>
            </div>
          )}
        </div>

        {/* stamp */}
        <div
          style={{
            position: "absolute", top: 70, right: 56, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            width: 260, height: 260, borderRadius: 999, border: "8px solid #D4FF3A", color: "#D4FF3A", transform: "rotate(-14deg)",
          }}
        >
          <div style={{ fontSize: 58, fontWeight: 900, letterSpacing: -2, lineHeight: 1 }}>CALLED</div>
          <div style={{ fontSize: 58, fontWeight: 900, letterSpacing: -2, lineHeight: 1 }}>IT</div>
          <div style={{ fontSize: 16, marginTop: 8, letterSpacing: 4 }}>VERIFIED WIN</div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 12, background: "#D4FF3A", display: "flex" }} />
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
      fonts: font ? [{ name: "Inter Tight", data: font, weight: 800, style: "normal" }] : undefined,
    },
  );
}
