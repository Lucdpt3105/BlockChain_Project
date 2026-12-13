import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", flexDirection: "column", background: "linear-gradient(120deg,#101015,#20264d,#32172d)", color: "#f4f4fa", fontFamily: "sans-serif" }}><div style={{ fontSize: 96, fontWeight: 700, letterSpacing: 20 }}>KRYPT</div><div style={{ fontSize: 30, marginTop: 28 }}>Digital art on blockchain</div></div>, size);
}
