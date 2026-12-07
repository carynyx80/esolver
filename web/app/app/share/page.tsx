import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@called/core";

type SP = { q?: string; side?: string; m?: string; p?: string };
function og(sp: SP) {
  const p = new URLSearchParams();
  if (sp.q) p.set("q", sp.q.slice(0, 200));
  p.set("side", sp.side === "NO" ? "NO" : "YES");
  if (sp.m) p.set("m", sp.m);
  if (sp.p) p.set("p", sp.p);
  return `/api/og?${p.toString()}`;
}

export function generateMetadata({ searchParams }: { searchParams: SP }): Metadata {
  const title = `I called it on ${APP_NAME}`;
  const description = searchParams.q ? `${searchParams.side === "NO" ? "NO" : "YES"} on “${searchParams.q}” — ${searchParams.m ?? "?"}×` : "Bet on what happens next.";
  const image = { url: og(searchParams), width: 1200, height: 630 };
  return { title, description, openGraph: { title, description, images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image.url] } };
}

export default function SharePage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto max-w-3xl py-6">
      <h1 className="font-display text-4xl font-extrabold tracking-tightest md:text-6xl">Called it.</h1>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={og(searchParams)} alt="I called it share card" width={1200} height={630} className="mt-6 aspect-[1200/630] w-full rounded-2xl border border-line" />
      <Link href="/app" className="mt-6 inline-flex h-12 items-center rounded-full bg-lime px-6 font-semibold text-black">Make your own call</Link>
    </div>
  );
}
