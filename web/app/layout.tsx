import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Inter_Tight } from "next/font/google";
import { APP_NAME } from "@called/core";
import "./globals.css";

const display = Inter_Tight({ subsets: ["latin"], variable: "--font-display", weight: ["400", "500", "700", "800", "900"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: `${APP_NAME} — Call it. Get paid.`,
  description: "Bet on what happens next. Instant fills, parlays, cash out anytime. Built on Elysium.",
  openGraph: { title: `${APP_NAME} — Call it. Get paid.`, description: "Instant-fill prediction markets on Elysium." },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#000000", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${display.variable}`}>
      <body className="grain bg-ink text-white">{children}</body>
    </html>
  );
}
