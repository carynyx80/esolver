import { ImageResponse } from "next/og";
import { APP_NAME, ELYSIUM } from "@called/core";

export const alt = `${APP_NAME}: Call it. Get paid.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#000", color: "#fff", padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, fontWeight: 900, letterSpacing: -1.5 }}>
          <div style={{ width: 36, height: 36, borderRadius: 999, background: "#D4FF3A", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 10, height: 10, borderRadius: 999, background: "#000" }} />
          </div>
          {APP_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 150, fontWeight: 900, lineHeight: 0.86, letterSpacing: -8 }}>
          <span>CALL IT.</span>
          <span style={{ display: "flex" }}>
            GET PAID<span style={{ color: "#D4FF3A" }}>.</span>
          </span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28, color: "#8A8A8A" }}>
          <span>Instant fills · Parlays · Cash out anytime · {ELYSIUM.name}</span>
          <div style={{ display: "flex", gap: 12 }}>
            <span style={{ background: "#D4FF3A", color: "#000", padding: "10px 22px", borderRadius: 14, fontWeight: 700 }}>YES</span>
            <span style={{ border: "3px solid #fff", color: "#fff", padding: "7px 22px", borderRadius: 14, fontWeight: 700 }}>NO</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
