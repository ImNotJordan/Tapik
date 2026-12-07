import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand";

/** The picture shown when tapik.online is shared on Messenger, Facebook, Viber or X. Built once at build time. */
export const alt = `${BRAND.name}: ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#0b1c16",
          color: "#f5f5f7",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 22, height: 22, borderRadius: 999, background: "#7dcea8" }} />
          <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -1 }}>{BRAND.domain}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 150, fontWeight: 700, letterSpacing: -6, lineHeight: 1 }}>{BRAND.name}</div>
          <div style={{ fontSize: 52, fontWeight: 700, letterSpacing: -1.5, color: "#c5d0c9" }}>{BRAND.tagline}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 30, color: "#c5d0c9" }}>
          <span>NFC tap</span>
          <span style={{ color: "#7dcea8" }}>·</span>
          <span>QR code</span>
          <span style={{ color: "#7dcea8" }}>·</span>
          <span>Link</span>
        </div>
      </div>
    ),
    size,
  );
}
