import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Instrument_Serif } from "next/font/google";
import { APP_NAME } from "@called/core";
import "./globals.css";

const serif = Instrument_Serif({ subsets: ["latin"], variable: "--font-serif", weight: "400", style: ["normal", "italic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://resolvedmarkets.vercel.app"),
  title: `${APP_NAME} — Call it. Get paid.`,
  description: "Bet on what happens next. Instant fills, parlays, cash out anytime. Built on Elysium.",
  openGraph: { title: `${APP_NAME} — Call it. Get paid.`, description: "Instant-fill prediction markets on Elysium." },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#F4F1E9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${serif.variable}`}>
      <body className="bg-paper text-ink">{children}</body>
    </html>
  );
}
